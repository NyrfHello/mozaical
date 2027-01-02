const STORAGE_KEY = "mozaical.downloadHistory.v1";
const MAX_ENTRIES = 20;
const DEFAULT_VISIBLE = 5;
function strField(value) {
    return typeof value === "string" ? value.trim() : "";
}
function normalizeEntry(raw) {
    const thumb = typeof raw.thumbnail === "string" ? raw.thumbnail : "";
    return {
        id: typeof raw.id === "string" ? raw.id : "",
        title: strField(raw.title),
        artist: strField(raw.artist),
        album: strField(raw.album),
        year: strField(raw.year),
        genre: strField(raw.genre),
        format: strField(raw.format).toLowerCase(),
        filename: strField(raw.filename),
        source: strField(raw.source).toLowerCase(),
        thumbnail: /^https?:\/\//i.test(thumb) ? thumb : "",
        timestamp: typeof raw.timestamp === "string" ? raw.timestamp : "",
    };
}
function loadEntries() {
    try {
        const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        if (!Array.isArray(parsed))
            return [];
        return parsed
            .filter((entry) => {
            return (Boolean(entry) &&
                typeof entry === "object" &&
                typeof entry.title === "string" &&
                entry.title.trim() !== "");
        })
            .map(normalizeEntry)
            .slice(0, MAX_ENTRIES);
    }
    catch {
        return [];
    }
}
function formatTimestamp(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime()))
        return "";
    return date.toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    });
}
function createThumb(entry) {
    const thumb = document.createElement("div");
    thumb.className = "history-thumb";
    thumb.setAttribute("aria-hidden", "true");
    if (entry.thumbnail) {
        const img = document.createElement("img");
        img.src = entry.thumbnail;
        img.alt = "";
        img.loading = "lazy";
        img.addEventListener("error", () => img.remove());
        thumb.appendChild(img);
    }
    return thumb;
}
export function initHistory() {
    const list = document.getElementById("history-list");
    const empty = document.getElementById("history-empty");
    const clearBtn = document.getElementById("history-clear");
    const moreBtn = document.getElementById("history-more");
    const historySection = document.getElementById("history-section");
    if (!list || !empty || !clearBtn)
        return;
    let entries = loadEntries();
    let expanded = false;
    const save = () => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
        }
        catch {
            // Ignore storage errors (private mode / quota).
        }
    };
    const render = () => {
        list.replaceChildren();
        const hasEntries = entries.length > 0;
        list.hidden = !hasEntries;
        empty.hidden = hasEntries;
        clearBtn.hidden = !hasEntries;
        if (!hasEntries) {
            expanded = false;
            if (moreBtn)
                moreBtn.hidden = true;
            return;
        }
        const hiddenCount = entries.length - DEFAULT_VISIBLE;
        if (hiddenCount <= 0) {
            expanded = false;
        }
        const visibleEntries = !expanded && hiddenCount > 0 ? entries.slice(0, DEFAULT_VISIBLE) : entries;
        if (moreBtn) {
            moreBtn.hidden = hiddenCount <= 0;
            if (hiddenCount > 0) {
                moreBtn.textContent = expanded ? "Show less" : `View +${hiddenCount} more`;
                moreBtn.setAttribute("aria-expanded", expanded ? "true" : "false");
            }
        }
        const fragment = document.createDocumentFragment();
        for (const entry of visibleEntries) {
            const item = document.createElement("li");
            item.className = "history-item";
            if (entry.filename)
                item.title = entry.filename;
            const meta = document.createElement("div");
            meta.className = "history-meta";
            const title = document.createElement("strong");
            title.textContent = entry.title;
            meta.appendChild(title);
            if (entry.artist) {
                const artist = document.createElement("span");
                artist.textContent = entry.artist;
                meta.appendChild(artist);
            }
            const details = document.createElement("small");
            const format = document.createElement("span");
            format.className = "history-format";
            format.textContent = (entry.format || "audio").toUpperCase();
            details.appendChild(format);
            const when = formatTimestamp(entry.timestamp);
            if (when) {
                const time = document.createElement("time");
                time.dateTime = entry.timestamp;
                time.textContent = when;
                details.appendChild(time);
            }
            meta.appendChild(details);
            const removeBtn = document.createElement("button");
            removeBtn.type = "button";
            removeBtn.className = "history-remove-btn";
            removeBtn.setAttribute("aria-label", `Remove ${entry.title} from download history`);
            removeBtn.title = "Remove from history";
            removeBtn.textContent = "×";
            removeBtn.addEventListener("click", () => {
                entries = entries.filter((existing) => existing !== entry);
                save();
                render();
                if (!entries.length)
                    historySection?.focus();
            });
            const loadBtn = document.createElement("button");
            loadBtn.type = "button";
            loadBtn.className = "history-load-btn";
            loadBtn.setAttribute("aria-label", `Load ${entry.title}${entry.artist ? ` by ${entry.artist}` : ""} to re-export`);
            loadBtn.append(createThumb(entry), meta);
            loadBtn.addEventListener("click", () => {
                document.dispatchEvent(new CustomEvent("mozaical:history-select", { detail: { ...entry } }));
            });
            item.append(loadBtn, removeBtn);
            fragment.appendChild(item);
        }
        list.appendChild(fragment);
    };
    document.addEventListener("mozaical:download", (event) => {
        const detail = event.detail || {};
        const title = strField(detail.title);
        if (!title)
            return;
        const entry = normalizeEntry({
            id: typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
            title,
            artist: detail.artist,
            album: detail.album,
            year: detail.year,
            genre: detail.genre,
            format: detail.format,
            filename: detail.filename,
            source: detail.source,
            thumbnail: detail.thumbnail,
            timestamp: new Date().toISOString(),
        });
        entries = [entry, ...entries].slice(0, MAX_ENTRIES);
        save();
        render();
    });
    moreBtn?.addEventListener("click", () => {
        expanded = !expanded;
        render();
    });
    clearBtn.addEventListener("click", () => {
        entries = [];
        expanded = false;
        save();
        render();
        historySection?.focus();
    });
    window.addEventListener("storage", (event) => {
        if (event.key !== STORAGE_KEY)
            return;
        entries = loadEntries();
        render();
    });
    render();
}
