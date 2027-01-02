// Download history persisted in localStorage
(() => {
  const STORAGE_KEY = "mozaical.downloadHistory.v1";
  const MAX_ENTRIES = 20;
  const list = document.getElementById("history-list");
  const empty = document.getElementById("history-empty");
  const clearBtn = document.getElementById("history-clear");
  const historySection = document.getElementById("history-section");
  if (!list || !empty || !clearBtn) return;

  const normalizeEntry = (entry) => ({
    id: typeof entry.id === "string" ? entry.id : "",
    title: entry.title.trim(),
    artist: typeof entry.artist === "string" ? entry.artist.trim() : "",
    format: typeof entry.format === "string" ? entry.format.trim().toLowerCase() : "",
    filename: typeof entry.filename === "string" ? entry.filename.trim() : "",
    source: typeof entry.source === "string" ? entry.source.trim().toLowerCase() : "",
    thumbnail:
      typeof entry.thumbnail === "string" && /^https?:\/\//i.test(entry.thumbnail)
        ? entry.thumbnail
        : "",
    timestamp: typeof entry.timestamp === "string" ? entry.timestamp : "",
  });

  const load = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((entry) => entry && typeof entry === "object" && typeof entry.title === "string" && entry.title.trim())
        .map(normalizeEntry)
        .slice(0, MAX_ENTRIES);
    } catch (_) {
      return [];
    }
  };

  let entries = load();

  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch (_) {}
  };

  const formatTimestamp = (value) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString(undefined, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const createThumb = (entry) => {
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
  };

  const render = () => {
    list.replaceChildren();
    const hasEntries = entries.length > 0;
    list.hidden = !hasEntries;
    empty.hidden = hasEntries;
    clearBtn.hidden = !hasEntries;
    if (!hasEntries) return;

    const fragment = document.createDocumentFragment();
    for (const entry of entries) {
      const item = document.createElement("li");
      item.className = "history-item";
      if (entry.filename) item.title = entry.filename;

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
      item.append(createThumb(entry), meta);
      fragment.appendChild(item);
    }

    list.appendChild(fragment);
  };

  document.addEventListener("mozaical:download", (event) => {
    const detail = event.detail || {};
    const title = String(detail.title || "").trim();
    if (!title) return;
    const entry = normalizeEntry({
      id:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      title,
      artist: detail.artist,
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

  clearBtn.addEventListener("click", () => {
    entries = [];
    save();
    render();
    if (historySection) historySection.focus();
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    entries = load();
    render();
  });

  render();
})();
