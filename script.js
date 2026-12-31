// 1. Setup Drag & Drop, Clipboard Paste, and URL Previews for Cover & Album images
let onCustomArtChange = () => {};

function setupImageZone(dropZoneId, fileInputId, urlInputId, previewId) {
  const dropZone = document.getElementById(dropZoneId);
  const fileInput = document.getElementById(fileInputId);
  const urlInput = document.getElementById(urlInputId);
  const preview = document.getElementById(previewId);

  const showPreview = (src) => {
    preview.src = src;
    preview.hidden = false;
  };

  preview.addEventListener("error", () => {
    preview.hidden = true;
  });

  const assignFile = (file) => {
    const dt = new DataTransfer();
    dt.items.add(file);
    fileInput.files = dt.files;
    urlInput.value = "";
    showPreview(URL.createObjectURL(file));
    onCustomArtChange();
  };

  dropZone.addEventListener("click", () => fileInput.click());

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("dragover");
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");

    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith("image/")) {
      assignFile(file);
      return;
    }

    const droppedUrl = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
    if (droppedUrl && droppedUrl.startsWith("http")) {
      fileInput.value = "";
      urlInput.value = droppedUrl.trim();
      showPreview(droppedUrl.trim());
      onCustomArtChange();
    }
  });

  urlInput.addEventListener("paste", (e) => {
    if (e.clipboardData && e.clipboardData.files.length > 0) {
      const file = e.clipboardData.files[0];
      if (file.type.startsWith("image/")) {
        e.preventDefault();
        assignFile(file);
      }
    }
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (file) {
      urlInput.value = "";
      showPreview(URL.createObjectURL(file));
    }
    onCustomArtChange();
  });

  urlInput.addEventListener("input", () => {
    const url = urlInput.value.trim();
    if (url.startsWith("http")) {
      fileInput.value = "";
      showPreview(url);
    } else if (!fileInput.files.length) {
      preview.hidden = true;
    }
    onCustomArtChange();
  });
}

setupImageZone("cover-drop", "cover-file", "cover-url", "cover-preview");
setupImageZone("album-drop", "album-file", "album-url", "album-preview");

// 1b. YouTube / iTunes Search & Pick
const searchInput = document.getElementById("yt-search-input");
const searchBtn = document.getElementById("search-btn");
const searchStatus = document.getElementById("search-status");
const searchResults = document.getElementById("search-results");
const searchPagination = document.getElementById("search-pagination");
const searchPrevBtn = document.getElementById("search-prev-btn");
const searchNextBtn = document.getElementById("search-next-btn");
const searchPageInfo = document.getElementById("search-page-info");
const sourceRadios = document.querySelectorAll('input[name="search_source"]');
const musicLinkInput = document.getElementById("music-link");
const songTitleInput = document.getElementById("song-title");
const artistNameInput = document.getElementById("artist-name");
const albumNameInput = document.getElementById("album-name");
const coverUrlInput = document.getElementById("cover-url");
const coverFileInput = document.getElementById("cover-file");
const albumUrlInput = document.getElementById("album-url");
const albumFileInput = document.getElementById("album-file");
const coverPreview = document.getElementById("cover-preview");
const coverStatus = document.getElementById("cover-status");

let selectedResultUrl = "";
let selectedThumbnail = "";
let selectedSource = "";
let searchRequestSeq = 0;
let currentSearchQuery = "";
let currentSearchSource = "youtube";
let currentSearchPage = 1;
let currentHasMore = false;

function getSearchSource() {
  const checked = document.querySelector('input[name="search_source"]:checked');
  return checked ? checked.value : "youtube";
}

function isHttpUrl(value) {
  return typeof value === "string" && /^https?:\/\//i.test(value);
}

function hasCustomCover() {
  return coverUrlInput.value.trim() !== "" || coverFileInput.files.length > 0;
}

function hasCustomAlbum() {
  return albumUrlInput.value.trim() !== "" || albumFileInput.files.length > 0;
}

function syncFallbackCoverPreview() {
  if (hasCustomCover()) {
    coverStatus.hidden = true;
    coverStatus.textContent = "";
    return;
  }
  if (selectedThumbnail && !hasCustomAlbum()) {
    const label = selectedSource === "itunes" ? "Spotify album cover" : "YouTube thumbnail";
    coverPreview.src = selectedThumbnail;
    coverPreview.hidden = false;
    coverStatus.textContent = `Using ${label} as cover (upload or paste an image to override).`;
    coverStatus.hidden = false;
  } else {
    coverPreview.hidden = true;
    coverStatus.hidden = true;
    coverStatus.textContent = "";
  }
}

onCustomArtChange = syncFallbackCoverPreview;

sourceRadios.forEach((radio) => {
  radio.addEventListener("change", () => {
    const label = getSearchSource() === "itunes" ? "Spotify" : "YouTube";
    searchInput.placeholder = `Search ${label} song or artist...`;
  });
});

function setSearchStatus(msg) {
  if (!msg) {
    searchStatus.hidden = true;
    searchStatus.textContent = "";
    return;
  }
  searchStatus.textContent = msg;
  searchStatus.hidden = false;
}

function selectSearchResult(item, clickedBtn) {
  selectedResultUrl = item.url;
  selectedThumbnail = isHttpUrl(item.thumbnail) ? item.thumbnail : "";
  selectedSource = item.source || getSearchSource();
  musicLinkInput.value = item.url;
  songTitleInput.value = item.title || "";
  artistNameInput.value = item.artist || "";
  albumNameInput.value = item.album || "";
  syncFallbackCoverPreview();

  searchResults.querySelectorAll("button.search-result-item").forEach((btn) => {
    const active = btn === clickedBtn;
    btn.classList.toggle("selected", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function renderSearchResults(results, source, page, hasMore) {
  searchResults.replaceChildren();
  const label = source === "itunes" ? "Spotify" : "YouTube";
  if (!results.length) {
    searchResults.hidden = true;
    searchPagination.hidden = page <= 1;
    searchPageInfo.textContent = `Page ${page}`;
    searchPrevBtn.disabled = page <= 1;
    searchNextBtn.disabled = true;
    setSearchStatus(page > 1 ? `No more ${label} results on page ${page}.` : `No ${label} results found.`);
    return;
  }

  for (const item of results) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "search-result-item";
    btn.setAttribute("aria-pressed", "false");

    if (isHttpUrl(item.thumbnail)) {
      const img = document.createElement("img");
      img.src = item.thumbnail;
      img.alt = "";
      img.width = 48;
      img.loading = "lazy";
      btn.appendChild(img);
    }

    const meta = document.createElement("span");
    meta.className = "search-result-meta";

    const title = document.createElement("strong");
    title.textContent = item.title || item.raw_title || "Untitled";
    meta.appendChild(title);

    const subParts = [];
    if (item.artist) subParts.push(item.artist);
    if (item.album) subParts.push(item.album);
    else if (item.channel && item.channel !== item.artist) subParts.push(item.channel);
    if (item.duration) subParts.push(item.duration);
    if (subParts.length) {
      const sub = document.createElement("small");
      sub.textContent = subParts.join(" · ");
      meta.appendChild(sub);
    }

    btn.appendChild(meta);
    btn.addEventListener("click", () => selectSearchResult(item, btn));
    li.appendChild(btn);
    searchResults.appendChild(li);
  }

  searchResults.hidden = false;
  searchPagination.hidden = false;
  searchPageInfo.textContent = `Page ${page}`;
  searchPrevBtn.disabled = page <= 1;
  searchNextBtn.disabled = !hasMore;
  setSearchStatus(`Page ${page}: showing ${results.length} ${label} results. Click one to fill link, title, artist, and cover.`);
}

async function runSearch(page = 1, useActiveSearch = false) {
  const query = useActiveSearch ? currentSearchQuery : searchInput.value.trim();
  const source = useActiveSearch ? currentSearchSource : getSearchSource();
  const label = source === "itunes" ? "Spotify" : "YouTube";
  if (!query) {
    setSearchStatus("Enter a song name or artist to search.");
    searchResults.hidden = true;
    searchPagination.hidden = true;
    return;
  }

  const targetPage = Math.max(1, page);
  const reqId = ++searchRequestSeq;
  searchBtn.disabled = true;
  searchPrevBtn.disabled = true;
  searchNextBtn.disabled = true;
  setSearchStatus(`Searching ${label} (page ${targetPage})...`);
  searchResults.hidden = true;

  try {
    const res = await fetch(
      `convert.php?action=search&source=${encodeURIComponent(source)}&q=${encodeURIComponent(query)}&page=${targetPage}`
    );
    const data = await res.json().catch(() => ({}));
    if (reqId !== searchRequestSeq) return;
    if (!res.ok) {
      throw new Error(data.detail || "Search failed.");
    }
    currentSearchQuery = query;
    currentSearchSource = source;
    currentSearchPage = Number(data.page) || targetPage;
    currentHasMore = Boolean(data.has_more);
    renderSearchResults(
      Array.isArray(data.results) ? data.results : [],
      source,
      currentSearchPage,
      currentHasMore
    );
  } catch (error) {
    if (reqId !== searchRequestSeq) return;
    searchPrevBtn.disabled = currentSearchPage <= 1;
    searchNextBtn.disabled = !currentHasMore;
    setSearchStatus(`Search error: ${error.message}`);
  } finally {
    if (reqId === searchRequestSeq) {
      searchBtn.disabled = false;
    }
  }
}

searchBtn.addEventListener("click", () => runSearch(1, false));
searchPrevBtn.addEventListener("click", () => {
  if (currentSearchPage > 1) runSearch(currentSearchPage - 1, true);
});
searchNextBtn.addEventListener("click", () => runSearch(currentSearchPage + 1, true));
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    runSearch(1, false);
  }
});

// 2. Display selected local audio filename
const audioInput = document.getElementById("audio-file");
const audioFilename = document.getElementById("audio-filename");

audioInput.addEventListener("change", () => {
  audioFilename.textContent = audioInput.files[0]
    ? audioInput.files[0].name
    : "No file selected";
});

async function tryFetchImageInBrowser(url, filename) {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: "cors", credentials: "omit" });
    if (res.ok) {
      const blob = await res.blob();
      if (blob.type.startsWith("image/") && blob.size > 100) {
        return new File([blob], filename, { type: blob.type });
      }
    }
  } catch (_) {}
  return null;
}

// 3. Send data to convert.php
const form = document.getElementById("music-form");
const processBtn = document.getElementById("process-btn");

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const link = document.getElementById("music-link").value.trim();
  const songTitle = document.getElementById("song-title").value.trim();
  const artistName = document.getElementById("artist-name").value.trim();
  const coverUrl = document.getElementById("cover-url").value.trim();
  const albumUrl = document.getElementById("album-url").value.trim();
  let coverFile = document.getElementById("cover-file").files[0];
  let albumFile = document.getElementById("album-file").files[0];
  const audioFile = document.getElementById("audio-file").files[0];
  const format = document.querySelector('input[name="format"]:checked').value;

  if (!link && !audioFile) {
    alert("Please search and pick a song or select a local audio file first.");
    return;
  }

  const originalText = processBtn.textContent;
  processBtn.disabled = true;
  processBtn.textContent = `Converting to .${format.toUpperCase()}...`;

  try {
    if (!coverFile && coverUrl) {
      coverFile = await tryFetchImageInBrowser(coverUrl, "cover_browser_img");
    }
    if (!albumFile && albumUrl) {
      albumFile = await tryFetchImageInBrowser(albumUrl, "album_browser_img");
    }

    const albumName = albumNameInput.value.trim();
    const formData = new FormData();
    formData.append("link", link);
    formData.append("song_title", songTitle);
    formData.append("artist_name", artistName);
    if (albumName) formData.append("album_name", albumName);
    formData.append("audio_format", format);
    formData.append("cover_url", coverUrl);
    formData.append("album_url", albumUrl);
    if (selectedSource === "itunes" && selectedThumbnail && !coverFile && !coverUrl && !albumFile && !albumUrl) {
      formData.append("fallback_cover_url", selectedThumbnail);
    }
    if (coverFile) formData.append("cover_file", coverFile);
    if (albumFile) formData.append("album_file", albumFile);
    if (audioFile) formData.append("audio_file", audioFile);

    const response = await fetch("convert.php", {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      let errMsg = "Conversion failed";
      try {
        const err = await response.json();
        if (err.detail) errMsg = err.detail;
      } catch (_) {}
      throw new Error(errMsg);
    }

    const disposition = response.headers.get("Content-Disposition");
    let filename = `audio.${format}`;

    if (disposition) {
      const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      if (utf8Match && utf8Match[1]) {
        filename = decodeURIComponent(utf8Match[1]);
      } else {
        const standardMatch = disposition.match(/filename="([^"]+)"/i);
        if (standardMatch && standardMatch[1]) {
          filename = standardMatch[1];
        }
      }
    }

    const blob = await response.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(downloadUrl);

    processBtn.textContent = "Downloaded!";
    setTimeout(() => {
      processBtn.textContent = originalText;
    }, 2500);
  } catch (error) {
    alert(`Error: ${error.message}`);
    processBtn.textContent = originalText;
  } finally {
    processBtn.disabled = false;
  }
});
