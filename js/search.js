// YouTube / Spotify (iTunes-backed) search, pagination, and fallback cover preview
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
const searchEmpty = document.getElementById("search-empty");
const barTrack = document.getElementById("bar-track");
const barCover = document.getElementById("bar-cover");
const barTitle = document.getElementById("bar-title");
const barArtist = document.getElementById("bar-artist");

let selectedResultUrl = "";
let selectedResultTitle = "";
let selectedResultArtist = "";
let selectedThumbnail = "";
let selectedSource = "";
let failedCoverSrc = "";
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
    const label = selectedSource === "itunes" ? "spotify album cover" : "youtube thumbnail";
    coverPreview.src = selectedThumbnail;
    coverPreview.hidden = false;
    coverStatus.textContent = `using ${label} as cover (upload or paste an image to override).`;
    coverStatus.hidden = false;
  } else {
    coverPreview.hidden = true;
    coverStatus.hidden = true;
    coverStatus.textContent = "";
  }
}

function setBarEmpty(empty) {
  barTrack.classList.toggle("is-empty", empty);
  if (empty) {
    barCover.hidden = true;
    barCover.removeAttribute("src");
  }
}

function syncActionBar() {
  barTitle.textContent = songTitleInput.value.trim() || selectedResultTitle || "No track selected";
  barArtist.textContent = artistNameInput.value.trim() || selectedResultArtist || "Search a track or upload audio";

  const previewSrc = (!coverPreview.hidden && coverPreview.getAttribute("src")) || "";
  const coverSrc = previewSrc || (isHttpUrl(selectedThumbnail) ? selectedThumbnail : "");
  if (!coverSrc || coverSrc === failedCoverSrc) {
    setBarEmpty(true);
    return;
  }

  barTrack.classList.remove("is-empty");
  barCover.hidden = false;
  if (barCover.getAttribute("src") !== coverSrc) {
    barCover.src = coverSrc;
  }
}

barCover.addEventListener("error", () => {
  failedCoverSrc = barCover.getAttribute("src") || "";
  setBarEmpty(true);
});

barCover.addEventListener("load", () => {
  failedCoverSrc = "";
});

onCustomArtChange = () => {
  syncFallbackCoverPreview();
  syncActionBar();
};

sourceRadios.forEach((radio) => {
  radio.addEventListener("change", () => {
    const label = getSearchSource() === "itunes" ? "spotify" : "youtube";
    searchInput.placeholder = `search ${label} song or artist...`;
  });
});

function setSearchStatus(msg) {
  if (!msg) {
    searchStatus.hidden = true;
    searchStatus.textContent = "";
    searchEmpty.hidden = !searchResults.hidden;
    return;
  }
  searchStatus.textContent = msg;
  searchStatus.hidden = false;
  searchEmpty.hidden = true;
}

function selectSearchResult(item, clickedBtn) {
  selectedResultUrl = item.url;
  selectedResultTitle = item.title || item.raw_title || "";
  selectedResultArtist = item.artist || item.channel || "";
  selectedThumbnail = isHttpUrl(item.thumbnail) ? item.thumbnail : "";
  selectedSource = item.source || getSearchSource();
  musicLinkInput.value = item.url;
  songTitleInput.value = item.title || "";
  artistNameInput.value = item.artist || "";
  albumNameInput.value = item.album || "";
  syncFallbackCoverPreview();
  syncActionBar();

  searchResults.querySelectorAll("button.search-result-item").forEach((btn) => {
    const active = btn === clickedBtn;
    btn.classList.toggle("selected", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function renderSearchResults(results, source, page, hasMore) {
  searchResults.replaceChildren();
  searchEmpty.hidden = true;
  const label = source === "itunes" ? "spotify" : "youtube";
  if (!results.length) {
    searchResults.hidden = true;
    searchPagination.hidden = page <= 1;
    searchPageInfo.textContent = `page ${page}`;
    searchPrevBtn.disabled = page <= 1;
    searchNextBtn.disabled = true;
    setSearchStatus(page > 1 ? `no more ${label} results on page ${page}.` : `no ${label} results found.`);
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
    title.textContent = item.title || item.raw_title || "untitled";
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
  searchPageInfo.textContent = `page ${page}`;
  searchPrevBtn.disabled = page <= 1;
  searchNextBtn.disabled = !hasMore;
  setSearchStatus(`page ${page}: showing ${results.length} ${label} results. click one to fill link, title, artist, and cover.`);
}

async function runSearch(page = 1, useActiveSearch = false) {
  const query = useActiveSearch ? currentSearchQuery : searchInput.value.trim();
  const source = useActiveSearch ? currentSearchSource : getSearchSource();
  const label = source === "itunes" ? "spotify" : "youtube";
  if (!query) {
    setSearchStatus("enter a song name or artist to search.");
    searchResults.hidden = true;
    searchPagination.hidden = true;
    return;
  }

  const targetPage = Math.max(1, page);
  const reqId = ++searchRequestSeq;
  searchBtn.disabled = true;
  searchPrevBtn.disabled = true;
  searchNextBtn.disabled = true;
  setSearchStatus(`searching ${label} (page ${targetPage})...`);
  searchResults.hidden = true;

  try {
    const res = await fetch(
      `convert.php?action=search&source=${encodeURIComponent(source)}&q=${encodeURIComponent(query)}&page=${targetPage}`
    );
    const data = await res.json().catch(() => ({}));
    if (reqId !== searchRequestSeq) return;
    if (!res.ok) {
      throw new Error(data.detail || "search failed.");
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
    setSearchStatus(`search error: ${error.message}`);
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
songTitleInput.addEventListener("input", syncActionBar);
artistNameInput.addEventListener("input", syncActionBar);
