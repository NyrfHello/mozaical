// YouTube / Spotify (iTunes-backed) search, pagination, and fallback cover preview
const searchInput = document.getElementById("yt-search-input");
const searchHistoryList = document.getElementById("search-history-list");
const searchInputWrap = searchInput && typeof searchInput.closest === "function"
  ? searchInput.closest(".search-input-wrap")
  : null;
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
const audioFileInput = document.getElementById("audio-file");
const audioFilenameEl = document.getElementById("audio-filename");

const SEARCH_HISTORY_KEY = "mozaical.searchHistory.v1";
const MAX_SEARCH_HISTORY = 10;

let searchHistory = loadSearchHistory();

function loadSearchHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    const seen = new Set();
    const clean = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim().slice(0, 200);
      const key = trimmed.toLowerCase();
      if (!trimmed || seen.has(key)) continue;
      seen.add(key);
      clean.push(trimmed);
      if (clean.length >= MAX_SEARCH_HISTORY) break;
    }
    return clean;
  } catch (_) {
    return [];
  }
}

function saveSearchHistory() {
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(searchHistory));
  } catch (_) {}
}

function addSearchHistory(query) {
  const trimmed = String(query || "").trim().slice(0, 200);
  if (!trimmed) return;
  const key = trimmed.toLowerCase();
  searchHistory = [
    trimmed,
    ...searchHistory.filter((item) => item.toLowerCase() !== key),
  ].slice(0, MAX_SEARCH_HISTORY);
  saveSearchHistory();
}

function removeSearchHistory(query) {
  const key = String(query || "").toLowerCase();
  searchHistory = searchHistory.filter((item) => item.toLowerCase() !== key);
  saveSearchHistory();
  renderSearchHistory(true);
}

function hideSearchHistory() {
  if (!searchHistoryList) return;
  searchHistoryList.hidden = true;
}

function renderSearchHistory(show = false) {
  if (!searchHistoryList) return;
  const filter = searchInput.value.trim().toLowerCase();
  const matches = filter
    ? searchHistory.filter((item) => item.toLowerCase().includes(filter))
    : searchHistory;

  if (typeof searchHistoryList.replaceChildren === "function") {
    searchHistoryList.replaceChildren();
  }
  if (!show || !matches.length) {
    searchHistoryList.hidden = true;
    return;
  }

  for (const query of matches) {
    const li = document.createElement("li");
    li.className = "search-history-item";

    const selectBtn = document.createElement("button");
    selectBtn.type = "button";
    selectBtn.className = "search-history-query";
    selectBtn.textContent = query;
    selectBtn.addEventListener("click", () => {
      searchInput.value = query;
      hideSearchHistory();
      runSearch(1, false);
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "search-history-remove";
    removeBtn.setAttribute("aria-label", `Remove ${query} from search history`);
    removeBtn.title = "Remove from history";
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      removeSearchHistory(query);
      if (typeof searchInput.focus === "function") searchInput.focus();
    });

    li.appendChild(selectBtn);
    li.appendChild(removeBtn);
    searchHistoryList.appendChild(li);
  }

  searchHistoryList.hidden = false;
}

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

function setBarEmpty(empty) {
  barTrack.classList.toggle("is-empty", empty);
  if (empty) {
    barCover.hidden = true;
    barCover.removeAttribute("src");
  }
}

function syncActionBar() {
  const localFile = audioFileInput && audioFileInput.files[0];
  const localTitle = localFile ? localFile.name.replace(/\.[^.]+$/, "") : "";
  barTitle.textContent = songTitleInput.value.trim() || selectedResultTitle || localTitle || "No track selected";
  barArtist.textContent = artistNameInput.value.trim() || selectedResultArtist || (localFile ? "Local upload" : "Search a track or upload audio");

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

function clearSearchSelection() {
  const prevTitle = selectedResultTitle;
  const prevArtist = selectedResultArtist;
  selectedResultUrl = "";
  selectedResultTitle = "";
  selectedResultArtist = "";
  selectedThumbnail = "";
  selectedSource = "";
  musicLinkInput.value = "";
  albumNameInput.value = "";
  if (prevTitle && songTitleInput.value.trim() === prevTitle) {
    songTitleInput.value = "";
  }
  if (prevArtist && artistNameInput.value.trim() === prevArtist) {
    artistNameInput.value = "";
  }
  searchResults.querySelectorAll("button.search-result-item.selected").forEach((btn) => {
    btn.classList.remove("selected");
    btn.setAttribute("aria-pressed", "false");
  });
  syncFallbackCoverPreview();
  syncActionBar();
}

onCustomArtChange = () => {
  syncFallbackCoverPreview();
  syncActionBar();
};

onLocalAudioChange = (file) => {
  if (file) {
    clearSearchSelection();
  } else {
    syncActionBar();
  }
};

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
    searchEmpty.hidden = !searchResults.hidden;
    return;
  }
  searchStatus.textContent = msg;
  searchStatus.hidden = false;
  searchEmpty.hidden = true;
}

function selectSearchResult(item, clickedBtn) {
  if (audioFileInput && audioFileInput.value !== "") {
    audioFileInput.value = "";
  }
  if (audioFilenameEl) {
    audioFilenameEl.textContent = "No file selected";
  }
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
    if (!useActiveSearch) {
      addSearchHistory(query);
    }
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

searchBtn.addEventListener("click", () => {
  hideSearchHistory();
  runSearch(1, false);
});
searchPrevBtn.addEventListener("click", () => {
  if (currentSearchPage > 1) runSearch(currentSearchPage - 1, true);
});
searchNextBtn.addEventListener("click", () => runSearch(currentSearchPage + 1, true));
searchInput.addEventListener("focus", () => renderSearchHistory(true));
searchInput.addEventListener("click", () => renderSearchHistory(true));
searchInput.addEventListener("input", () => renderSearchHistory(true));
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    hideSearchHistory();
    runSearch(1, false);
  } else if (e.key === "Escape") {
    hideSearchHistory();
  }
});
if (searchHistoryList) {
  searchHistoryList.addEventListener("mousedown", (e) => {
    e.preventDefault();
  });
}
if (searchInputWrap) {
  searchInputWrap.addEventListener("focusout", (e) => {
    if (!searchInputWrap.contains(e.relatedTarget)) {
      hideSearchHistory();
    }
  });
}
if (typeof document.addEventListener === "function") {
  document.addEventListener("click", (e) => {
    if (searchInputWrap && !searchInputWrap.contains(e.target)) {
      hideSearchHistory();
    }
  });
}
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("storage", (e) => {
    if (e.key !== SEARCH_HISTORY_KEY) return;
    searchHistory = loadSearchHistory();
    if (searchHistoryList && !searchHistoryList.hidden) {
      renderSearchHistory(true);
    }
  });
}
songTitleInput.addEventListener("input", syncActionBar);
artistNameInput.addEventListener("input", syncActionBar);
