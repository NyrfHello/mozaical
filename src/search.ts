import { createPreviewSvg, stopPreviewAudio, togglePreviewAudio } from "./preview.js";
import { showToast } from "./toast.js";
import type { HistoryEntry, SearchItem, SearchResponse, SearchSource, SelectedTrack } from "./types.js";

const SEARCH_SOURCE_KEY = "mozaical.searchSource";

export interface SearchCallbacks {
  clearAudioInput: () => void;
  onAddSearchHistory: (query: string) => void;
  onHideSearchHistory: () => void;
  onSyncSearchClear: () => void;
}

export interface SearchController {
  searchInput: HTMLInputElement;
  runSearch: (page?: number, useActiveSearch?: boolean) => Promise<void>;
  getSelectedTrack: () => SelectedTrack;
  handleCustomArtChange: () => void;
  handleLocalAudioChange: (file: File | null) => void;
}

function isHttpUrl(value: unknown): value is string {
  return typeof value === "string" && /^https?:\/\//i.test(value);
}

export function initSearch(callbacks: SearchCallbacks): SearchController {
  const searchInput = document.getElementById("yt-search-input") as HTMLInputElement;
  const searchBtn = document.getElementById("search-btn") as HTMLButtonElement;
  const searchStatus = document.getElementById("search-status") as HTMLElement;
  const searchResults = document.getElementById("search-results") as HTMLUListElement;
  const searchPagination = document.getElementById("search-pagination") as HTMLElement;
  const searchPrevBtn = document.getElementById("search-prev-btn") as HTMLButtonElement;
  const searchNextBtn = document.getElementById("search-next-btn") as HTMLButtonElement;
  const searchPageInfo = document.getElementById("search-page-info") as HTMLElement;
  const sourceRadios = document.querySelectorAll<HTMLInputElement>('input[name="search_source"]');
  const musicLinkInput = document.getElementById("music-link") as HTMLInputElement;
  const songTitleInput = document.getElementById("song-title") as HTMLInputElement;
  const artistNameInput = document.getElementById("artist-name") as HTMLInputElement;
  const albumNameInput = document.getElementById("album-name") as HTMLInputElement;
  const trackYearInput = document.getElementById("track-year") as HTMLInputElement | null;
  const trackGenreInput = document.getElementById("track-genre") as HTMLInputElement | null;
  const coverUrlInput = document.getElementById("cover-url") as HTMLInputElement;
  const coverFileInput = document.getElementById("cover-file") as HTMLInputElement;
  const albumUrlInput = document.getElementById("album-url") as HTMLInputElement;
  const albumFileInput = document.getElementById("album-file") as HTMLInputElement;
  const coverPreview = document.getElementById("cover-preview") as HTMLImageElement;
  const coverStatus = document.getElementById("cover-status") as HTMLElement;
  const searchEmpty = document.getElementById("search-empty") as HTMLElement;
  const barTrack = document.getElementById("bar-track") as HTMLElement;
  const barCover = document.getElementById("bar-cover") as HTMLImageElement;
  const barTitle = document.getElementById("bar-title") as HTMLElement;
  const barArtist = document.getElementById("bar-artist") as HTMLElement;
  const audioFileInput = document.getElementById("audio-file") as HTMLInputElement | null;

  const selected: SelectedTrack = {
    url: "",
    title: "",
    artist: "",
    album: "",
    year: "",
    genre: "",
    thumbnail: "",
    source: "",
  };

  let failedCoverSrc = "";
  let searchRequestSeq = 0;
  let currentSearchQuery = "";
  let currentSearchSource: SearchSource = "youtube";
  let currentSearchPage = 1;
  let currentHasMore = false;

  const getSearchSource = (): SearchSource => {
    const checked = document.querySelector<HTMLInputElement>('input[name="search_source"]:checked');
    return checked?.value === "itunes" ? "itunes" : "youtube";
  };

  const hasCustomCover = (): boolean =>
    coverUrlInput.value.trim() !== "" || Boolean(coverFileInput.files?.length);

  const hasCustomAlbum = (): boolean =>
    albumUrlInput.value.trim() !== "" || Boolean(albumFileInput.files?.length);

  const syncFallbackCoverPreview = (): void => {
    if (hasCustomCover()) {
      coverStatus.hidden = true;
      coverStatus.textContent = "";
      return;
    }
    if (selected.thumbnail && !hasCustomAlbum()) {
      const label = selected.source === "itunes" ? "Spotify album cover" : "YouTube thumbnail";
      coverPreview.src = selected.thumbnail;
      coverPreview.hidden = false;
      coverStatus.textContent = `Using ${label} as cover (upload or paste an image to override).`;
      coverStatus.hidden = false;
    } else {
      coverPreview.hidden = true;
      coverStatus.hidden = true;
      coverStatus.textContent = "";
    }
  };

  const setBarEmpty = (empty: boolean): void => {
    barTrack.classList.toggle("is-empty", empty);
    if (empty) {
      barCover.hidden = true;
      barCover.removeAttribute("src");
    }
  };

  const syncSourcePlaceholder = (): void => {
    const label = getSearchSource() === "itunes" ? "Spotify" : "YouTube";
    searchInput.placeholder = `Search ${label} song or artist... (/ to focus)`;
  };

  const syncActionBar = (): void => {
    const localFile = audioFileInput?.files?.[0];
    const localTitle = localFile ? localFile.name.replace(/\.[^.]+$/, "") : "";
    barTitle.textContent = songTitleInput.value.trim() || selected.title || localTitle || "No track selected";
    barArtist.textContent =
      artistNameInput.value.trim() ||
      selected.artist ||
      (localFile ? "Local upload" : "Search a track or upload audio");

    const previewSrc = (!coverPreview.hidden && coverPreview.getAttribute("src")) || "";
    const coverSrc = previewSrc || (isHttpUrl(selected.thumbnail) ? selected.thumbnail : "");
    if (!coverSrc || coverSrc === failedCoverSrc) {
      setBarEmpty(true);
    } else {
      barTrack.classList.remove("is-empty");
      barCover.hidden = false;
      if (barCover.getAttribute("src") !== coverSrc) {
        barCover.src = coverSrc;
      }
    }
    document.dispatchEvent(new Event("mozaical:selection-change"));
  };

  barCover.addEventListener("error", () => {
    failedCoverSrc = barCover.getAttribute("src") || "";
    setBarEmpty(true);
  });

  barCover.addEventListener("load", () => {
    failedCoverSrc = "";
  });

  const clearSearchSelection = (): void => {
    const prevTitle = selected.title;
    const prevArtist = selected.artist;
    const prevAlbum = selected.album;
    const prevYear = selected.year;
    const prevGenre = selected.genre;

    selected.url = "";
    selected.title = "";
    selected.artist = "";
    selected.album = "";
    selected.year = "";
    selected.genre = "";
    selected.thumbnail = "";
    selected.source = "";
    musicLinkInput.value = "";

    if (prevTitle && songTitleInput.value.trim() === prevTitle) songTitleInput.value = "";
    if (prevArtist && artistNameInput.value.trim() === prevArtist) artistNameInput.value = "";
    if (prevAlbum && albumNameInput.value.trim() === prevAlbum) albumNameInput.value = "";
    if (trackYearInput && prevYear && trackYearInput.value.trim() === prevYear) trackYearInput.value = "";
    if (trackGenreInput && prevGenre && trackGenreInput.value.trim() === prevGenre) trackGenreInput.value = "";

    searchResults.querySelectorAll<HTMLButtonElement>("button.search-result-item.selected").forEach((btn) => {
      btn.classList.remove("selected");
      btn.setAttribute("aria-pressed", "false");
    });
    syncFallbackCoverPreview();
    syncActionBar();
  };

  const handleCustomArtChange = (): void => {
    syncFallbackCoverPreview();
    syncActionBar();
  };

  const handleLocalAudioChange = (file: File | null): void => {
    if (file) {
      stopPreviewAudio();
      clearSearchSelection();
    } else {
      syncActionBar();
    }
  };

  let savedSource = "";
  try {
    savedSource = localStorage.getItem(SEARCH_SOURCE_KEY) || "";
  } catch {
    // Ignore storage errors.
  }
  if (savedSource === "youtube" || savedSource === "itunes") {
    sourceRadios.forEach((radio) => {
      radio.checked = radio.value === savedSource;
    });
  }
  syncSourcePlaceholder();

  sourceRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      try {
        localStorage.setItem(SEARCH_SOURCE_KEY, getSearchSource());
      } catch {
        // Ignore storage errors.
      }
      syncSourcePlaceholder();
    });
  });

  const setSearchStatus = (msg: string): void => {
    if (!msg) {
      searchStatus.hidden = true;
      searchStatus.textContent = "";
      searchEmpty.hidden = !searchResults.hidden;
      return;
    }
    searchStatus.textContent = msg;
    searchStatus.hidden = false;
    searchEmpty.hidden = true;
  };

  const selectSearchResult = (item: SearchItem, clickedBtn: HTMLButtonElement): void => {
    callbacks.clearAudioInput();
    selected.url = item.url;
    selected.title = item.title || item.raw_title || "";
    selected.artist = item.artist || item.channel || "";
    selected.album = item.album || "";
    selected.year = item.year || "";
    selected.genre = item.genre || "";
    selected.thumbnail = isHttpUrl(item.thumbnail) ? item.thumbnail : "";
    selected.source = item.source || getSearchSource();

    musicLinkInput.value = item.url;
    songTitleInput.value = item.title || "";
    artistNameInput.value = item.artist || "";
    albumNameInput.value = item.album || "";
    if (trackYearInput) trackYearInput.value = item.year || "";
    if (trackGenreInput) trackGenreInput.value = item.genre || "";
    syncFallbackCoverPreview();
    syncActionBar();

    searchResults.querySelectorAll<HTMLButtonElement>("button.search-result-item").forEach((btn) => {
      const active = btn === clickedBtn;
      btn.classList.toggle("selected", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  };

  const renderSearchResults = (
    results: SearchItem[],
    source: SearchSource,
    page: number,
    hasMore: boolean
  ): void => {
    searchResults.replaceChildren();
    searchEmpty.hidden = true;
    const label = source === "itunes" ? "Spotify" : "YouTube";
    if (!results.length) {
      searchResults.hidden = true;
      searchPagination.hidden = page <= 1;
      searchPageInfo.textContent = `Page ${page}`;
      searchPrevBtn.disabled = page <= 1;
      searchNextBtn.disabled = true;
      setSearchStatus(
        page > 1 ? `No more ${label} results on page ${page}.` : `No ${label} results found.`
      );
      return;
    }

    for (const item of results) {
      const li = document.createElement("li");
      li.className = "search-result-row";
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

      const subParts: string[] = [];
      if (item.artist) subParts.push(item.artist);
      if (item.album) subParts.push(item.album);
      else if (item.channel && item.channel !== item.artist) subParts.push(item.channel);
      if (item.year) subParts.push(item.year);
      if (item.duration) subParts.push(item.duration);
      if (subParts.length) {
        const sub = document.createElement("small");
        sub.textContent = subParts.join(" · ");
        meta.appendChild(sub);
      }

      btn.appendChild(meta);
      btn.addEventListener("click", () => selectSearchResult(item, btn));
      li.appendChild(btn);

      if (isHttpUrl(item.preview_url)) {
        const previewBtn = document.createElement("button");
        const labelTitle = item.title || item.raw_title || "track";
        previewBtn.type = "button";
        previewBtn.className = "preview-play-btn";
        previewBtn.setAttribute("data-title", labelTitle);
        previewBtn.setAttribute("aria-pressed", "false");
        previewBtn.setAttribute("aria-label", `Preview ${labelTitle}`);
        previewBtn.title = "Play 30s preview";
        previewBtn.appendChild(createPreviewSvg("play"));
        previewBtn.appendChild(createPreviewSvg("pause"));
        previewBtn.addEventListener("click", () => togglePreviewAudio(item, previewBtn));
        li.appendChild(previewBtn);
      }

      searchResults.appendChild(li);
    }

    searchResults.hidden = false;
    searchPagination.hidden = false;
    searchPageInfo.textContent = `Page ${page}`;
    searchPrevBtn.disabled = page <= 1;
    searchNextBtn.disabled = !hasMore;
    setSearchStatus(
      `Page ${page}: showing ${results.length} ${label} results. Click one to fill link, title, artist, and cover.`
    );
  };

  const runSearch = async (page = 1, useActiveSearch = false): Promise<void> => {
    const query = useActiveSearch ? currentSearchQuery : searchInput.value.trim();
    const source: SearchSource = useActiveSearch ? currentSearchSource : getSearchSource();
    const label = source === "itunes" ? "Spotify" : "YouTube";
    if (!query) {
      setSearchStatus("Enter a song name or artist to search.");
      searchResults.hidden = true;
      searchPagination.hidden = true;
      return;
    }

    const targetPage = Math.max(1, page);
    const reqId = ++searchRequestSeq;
    stopPreviewAudio();
    searchBtn.disabled = true;
    searchPrevBtn.disabled = true;
    searchNextBtn.disabled = true;
    setSearchStatus(`Searching ${label} (page ${targetPage})...`);
    searchResults.hidden = true;

    try {
      const res = await fetch(
        `convert.php?action=search&source=${encodeURIComponent(source)}&q=${encodeURIComponent(query)}&page=${targetPage}`
      );
      const data = (await res.json().catch(() => ({}))) as SearchResponse;
      if (reqId !== searchRequestSeq) return;
      if (!res.ok) {
        throw new Error(data.detail || "Search failed.");
      }
      currentSearchQuery = query;
      currentSearchSource = source;
      currentSearchPage = Number(data.page) || targetPage;
      currentHasMore = Boolean(data.has_more);
      if (!useActiveSearch) {
        callbacks.onAddSearchHistory(query);
      }
      renderSearchResults(
        Array.isArray(data.results) ? data.results : [],
        source,
        currentSearchPage,
        currentHasMore
      );
    } catch (err) {
      if (reqId !== searchRequestSeq) return;
      searchPrevBtn.disabled = currentSearchPage <= 1;
      searchNextBtn.disabled = !currentHasMore;
      const message = err instanceof Error ? err.message : "Search failed.";
      setSearchStatus(`Search error: ${message}`);
    } finally {
      if (reqId === searchRequestSeq) {
        searchBtn.disabled = false;
      }
    }
  };

  searchBtn.addEventListener("click", () => {
    callbacks.onHideSearchHistory();
    void runSearch(1, false);
  });
  searchPrevBtn.addEventListener("click", () => {
    if (currentSearchPage > 1) void runSearch(currentSearchPage - 1, true);
  });
  searchNextBtn.addEventListener("click", () => {
    void runSearch(currentSearchPage + 1, true);
  });

  document.addEventListener("mozaical:history-select", (e: Event) => {
    const entry = (e as CustomEvent<Partial<HistoryEntry>>).detail || {};
    const title = String(entry.title || "").trim();
    const artist = String(entry.artist || "").trim();
    if (!title) return;
    stopPreviewAudio();
    clearSearchSelection();
    callbacks.clearAudioInput();
    songTitleInput.value = title;
    artistNameInput.value = artist === "Local upload" ? "" : artist;
    albumNameInput.value = String(entry.album || "").trim();
    if (trackYearInput) trackYearInput.value = String(entry.year || "").trim();
    if (trackGenreInput) trackGenreInput.value = String(entry.genre || "").trim();
    syncActionBar();
    if (entry.source === "local") {
      showToast("Loaded metadata from history. Upload your audio file to re-export.", "info");
      return;
    }
    const targetSource: SearchSource = entry.source === "spotify" ? "itunes" : "youtube";
    sourceRadios.forEach((radio) => {
      radio.checked = radio.value === targetSource;
    });
    syncSourcePlaceholder();
    const q = artist && artist !== "Local upload" ? `${artist} ${title}` : title;
    searchInput.value = q;
    callbacks.onSyncSearchClear();
    callbacks.onHideSearchHistory();
    void runSearch(1, false);
  });

  songTitleInput.addEventListener("input", syncActionBar);
  artistNameInput.addEventListener("input", syncActionBar);

  return {
    searchInput,
    runSearch,
    getSelectedTrack: () => ({ ...selected }),
    handleCustomArtChange,
    handleLocalAudioChange,
  };
}
