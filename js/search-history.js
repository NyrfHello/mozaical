const SEARCH_HISTORY_KEY = "mozaical.searchHistory.v1";
const MAX_SEARCH_HISTORY = 10;
function loadSearchHistory() {
    try {
        const parsed = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || "[]");
        if (!Array.isArray(parsed))
            return [];
        const seen = new Set();
        const clean = [];
        for (const item of parsed) {
            if (typeof item !== "string")
                continue;
            const trimmed = item.trim().slice(0, 200);
            const key = trimmed.toLowerCase();
            if (!trimmed || seen.has(key))
                continue;
            seen.add(key);
            clean.push(trimmed);
            if (clean.length >= MAX_SEARCH_HISTORY)
                break;
        }
        return clean;
    }
    catch {
        return [];
    }
}
export function initSearchHistory(searchInput, runSearch) {
    const searchClearBtn = document.getElementById("search-clear");
    const searchHistoryList = document.getElementById("search-history-list");
    const searchInputWrap = searchInput.closest(".search-input-wrap");
    let searchHistory = loadSearchHistory();
    let activeHistoryIndex = -1;
    let currentHistoryMatches = [];
    let historyDraftQuery = "";
    const syncSearchClear = () => {
        if (!searchClearBtn)
            return;
        searchClearBtn.hidden = searchInput.value === "";
    };
    const saveSearchHistory = () => {
        try {
            localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(searchHistory));
        }
        catch {
            // Ignore storage errors.
        }
    };
    const addSearchHistory = (query) => {
        const trimmed = query.trim().slice(0, 200);
        if (!trimmed)
            return;
        const key = trimmed.toLowerCase();
        searchHistory = [
            trimmed,
            ...searchHistory.filter((item) => item.toLowerCase() !== key),
        ].slice(0, MAX_SEARCH_HISTORY);
        saveSearchHistory();
    };
    const removeSearchHistory = (query) => {
        const key = query.toLowerCase();
        searchHistory = searchHistory.filter((item) => item.toLowerCase() !== key);
        saveSearchHistory();
        renderSearchHistory(true);
    };
    const hideSearchHistory = () => {
        activeHistoryIndex = -1;
        currentHistoryMatches = [];
        historyDraftQuery = "";
        if (!searchHistoryList)
            return;
        searchHistoryList.hidden = true;
    };
    const updateActiveHistoryItem = () => {
        if (!searchHistoryList)
            return;
        const rows = Array.from(searchHistoryList.children);
        rows.forEach((row, idx) => {
            const active = idx === activeHistoryIndex;
            row.classList.toggle("is-active", active);
            if (active && typeof row.scrollIntoView === "function") {
                row.scrollIntoView({ block: "nearest" });
            }
        });
        const nextVal = activeHistoryIndex >= 0 && currentHistoryMatches[activeHistoryIndex] !== undefined
            ? currentHistoryMatches[activeHistoryIndex]
            : historyDraftQuery;
        searchInput.value = nextVal;
        syncSearchClear();
        if (typeof searchInput.setSelectionRange === "function") {
            const len = nextVal.length;
            searchInput.setSelectionRange(len, len);
        }
    };
    const renderSearchHistory = (show = false) => {
        if (!searchHistoryList)
            return;
        const filter = searchInput.value.trim().toLowerCase();
        const matches = filter
            ? searchHistory.filter((item) => item.toLowerCase().includes(filter))
            : searchHistory;
        activeHistoryIndex = -1;
        currentHistoryMatches = matches;
        searchHistoryList.replaceChildren();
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
                syncSearchClear();
                hideSearchHistory();
                void runSearch(1, false);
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
                searchInput.focus();
            });
            li.appendChild(selectBtn);
            li.appendChild(removeBtn);
            searchHistoryList.appendChild(li);
        }
        searchHistoryList.hidden = false;
    };
    searchInput.addEventListener("focus", () => renderSearchHistory(true));
    searchInput.addEventListener("click", () => renderSearchHistory(true));
    searchInput.addEventListener("input", () => {
        syncSearchClear();
        renderSearchHistory(true);
    });
    searchInput.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!searchHistoryList || searchHistoryList.hidden) {
                renderSearchHistory(true);
            }
            if (!currentHistoryMatches.length)
                return;
            e.preventDefault();
            if (activeHistoryIndex === -1) {
                historyDraftQuery = searchInput.value;
                activeHistoryIndex = e.key === "ArrowDown" ? 0 : currentHistoryMatches.length - 1;
            }
            else if (e.key === "ArrowDown") {
                activeHistoryIndex =
                    activeHistoryIndex >= currentHistoryMatches.length - 1 ? -1 : activeHistoryIndex + 1;
            }
            else {
                activeHistoryIndex = activeHistoryIndex <= 0 ? -1 : activeHistoryIndex - 1;
            }
            updateActiveHistoryItem();
        }
        else if (e.key === "Enter") {
            const isOpen = searchHistoryList !== null && !searchHistoryList.hidden && currentHistoryMatches.length > 0;
            e.preventDefault();
            if (isOpen && activeHistoryIndex >= 0 && currentHistoryMatches[activeHistoryIndex]) {
                searchInput.value = currentHistoryMatches[activeHistoryIndex];
                syncSearchClear();
            }
            hideSearchHistory();
            void runSearch(1, false);
        }
        else if (e.key === "Escape") {
            if (activeHistoryIndex >= 0) {
                searchInput.value = historyDraftQuery;
                syncSearchClear();
            }
            hideSearchHistory();
        }
    });
    searchClearBtn?.addEventListener("click", () => {
        searchInput.value = "";
        syncSearchClear();
        hideSearchHistory();
        searchInput.focus();
    });
    syncSearchClear();
    searchHistoryList?.addEventListener("mousedown", (e) => {
        e.preventDefault();
    });
    searchInputWrap?.addEventListener("focusout", (e) => {
        const related = e.relatedTarget;
        if (!searchInputWrap.contains(related)) {
            hideSearchHistory();
        }
    });
    document.addEventListener("click", (e) => {
        if (searchInputWrap && !searchInputWrap.contains(e.target)) {
            hideSearchHistory();
        }
    });
    document.addEventListener("keydown", (e) => {
        if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey)
            return;
        const musicForm = document.getElementById("music-form");
        if (musicForm?.classList.contains("sidebar-open"))
            return;
        const target = e.target;
        const tag = target?.tagName.toUpperCase() || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
            return;
        }
        e.preventDefault();
        searchInput.focus();
    });
    window.addEventListener("storage", (e) => {
        if (e.key !== SEARCH_HISTORY_KEY)
            return;
        searchHistory = loadSearchHistory();
        if (searchHistoryList && !searchHistoryList.hidden) {
            renderSearchHistory(true);
        }
    });
    return { addSearchHistory, hideSearchHistory, syncSearchClear };
}
