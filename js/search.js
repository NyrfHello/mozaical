import { createPreviewSvg, stopPreviewAudio, togglePreviewAudio } from "./preview.js";
import { showToast } from "./toast.js";
const SEARCH_SOURCE_KEY = "mozaical.searchSource";
function isHttpUrl(value) {
    return typeof value === "string" && /^https?:\/\//i.test(value);
}
export function initSearch(callbacks) {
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
    const trackYearInput = document.getElementById("track-year");
    const trackGenreInput = document.getElementById("track-genre");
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
    const selected = {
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
    let currentSearchSource = "youtube";
    let currentSearchPage = 1;
    let currentHasMore = false;
    const getSearchSource = () => {
        const checked = document.querySelector('input[name="search_source"]:checked');
        return checked?.value === "itunes" ? "itunes" : "youtube";
    };
    const hasCustomCover = () => coverUrlInput.value.trim() !== "" || Boolean(coverFileInput.files?.length);
    const hasCustomAlbum = () => albumUrlInput.value.trim() !== "" || Boolean(albumFileInput.files?.length);
    const syncFallbackCoverPreview = () => {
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
        }
        else {
            coverPreview.hidden = true;
            coverStatus.hidden = true;
            coverStatus.textContent = "";
        }
    };
    const setBarEmpty = (empty) => {
        barTrack.classList.toggle("is-empty", empty);
        if (empty) {
            barCover.hidden = true;
            barCover.removeAttribute("src");
        }
    };
    const syncSourcePlaceholder = () => {
        const label = getSearchSource() === "itunes" ? "Spotify" : "YouTube";
        searchInput.placeholder = `Search ${label} song or artist... (/ to focus)`;
    };
    const syncActionBar = () => {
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
        }
        else {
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
    const clearSearchSelection = () => {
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
        if (prevTitle && songTitleInput.value.trim() === prevTitle)
            songTitleInput.value = "";
        if (prevArtist && artistNameInput.value.trim() === prevArtist)
            artistNameInput.value = "";
        if (prevAlbum && albumNameInput.value.trim() === prevAlbum)
            albumNameInput.value = "";
        if (trackYearInput && prevYear && trackYearInput.value.trim() === prevYear)
            trackYearInput.value = "";
        if (trackGenreInput && prevGenre && trackGenreInput.value.trim() === prevGenre)
            trackGenreInput.value = "";
        searchResults.querySelectorAll("button.search-result-item.selected").forEach((btn) => {
            btn.classList.remove("selected");
            btn.setAttribute("aria-pressed", "false");
        });
        syncFallbackCoverPreview();
        syncActionBar();
    };
    const handleCustomArtChange = () => {
        syncFallbackCoverPreview();
        syncActionBar();
    };
    const handleLocalAudioChange = (file) => {
        if (file) {
            stopPreviewAudio();
            clearSearchSelection();
        }
        else {
            syncActionBar();
        }
    };
    let savedSource = "";
    try {
        savedSource = localStorage.getItem(SEARCH_SOURCE_KEY) || "";
    }
    catch {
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
            }
            catch {
                // Ignore storage errors.
            }
            syncSourcePlaceholder();
        });
    });
    const setSearchStatus = (msg) => {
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
    const selectSearchResult = (item, clickedBtn) => {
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
        if (trackYearInput)
            trackYearInput.value = item.year || "";
        if (trackGenreInput)
            trackGenreInput.value = item.genre || "";
        syncFallbackCoverPreview();
        syncActionBar();
        searchResults.querySelectorAll("button.search-result-item").forEach((btn) => {
            const active = btn === clickedBtn;
            btn.classList.toggle("selected", active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        });
    };
    const renderSearchResults = (results, source, page, hasMore) => {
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
            const subParts = [];
            if (item.artist)
                subParts.push(item.artist);
            if (item.album)
                subParts.push(item.album);
            else if (item.channel && item.channel !== item.artist)
                subParts.push(item.channel);
            if (item.year)
                subParts.push(item.year);
            if (item.duration)
                subParts.push(item.duration);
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
        setSearchStatus(`Page ${page}: showing ${results.length} ${label} results. Click one to fill link, title, artist, and cover.`);
    };
    const runSearch = async (page = 1, useActiveSearch = false) => {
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
        stopPreviewAudio();
        searchBtn.disabled = true;
        searchPrevBtn.disabled = true;
        searchNextBtn.disabled = true;
        setSearchStatus(`Searching ${label} (page ${targetPage})...`);
        searchResults.hidden = true;
        try {
            const res = await fetch(`convert.php?action=search&source=${encodeURIComponent(source)}&q=${encodeURIComponent(query)}&page=${targetPage}`);
            const data = (await res.json().catch(() => ({})));
            if (reqId !== searchRequestSeq)
                return;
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
            renderSearchResults(Array.isArray(data.results) ? data.results : [], source, currentSearchPage, currentHasMore);
        }
        catch (err) {
            if (reqId !== searchRequestSeq)
                return;
            searchPrevBtn.disabled = currentSearchPage <= 1;
            searchNextBtn.disabled = !currentHasMore;
            const message = err instanceof Error ? err.message : "Search failed.";
            setSearchStatus(`Search error: ${message}`);
        }
        finally {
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
        if (currentSearchPage > 1)
            void runSearch(currentSearchPage - 1, true);
    });
    searchNextBtn.addEventListener("click", () => {
        void runSearch(currentSearchPage + 1, true);
    });
    document.addEventListener("mozaical:history-select", (e) => {
        const entry = e.detail || {};
        const title = String(entry.title || "").trim();
        const artist = String(entry.artist || "").trim();
        if (!title)
            return;
        stopPreviewAudio();
        clearSearchSelection();
        callbacks.clearAudioInput();
        songTitleInput.value = title;
        artistNameInput.value = artist === "Local upload" ? "" : artist;
        albumNameInput.value = String(entry.album || "").trim();
        if (trackYearInput)
            trackYearInput.value = String(entry.year || "").trim();
        if (trackGenreInput)
            trackGenreInput.value = String(entry.genre || "").trim();
        syncActionBar();
        if (entry.source === "local") {
            showToast("Loaded metadata from history. Upload your audio file to re-export.", "info");
            return;
        }
        const targetSource = entry.source === "spotify" ? "itunes" : "youtube";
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
