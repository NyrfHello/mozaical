function setupImageZone(dropZoneId, fileInputId, urlInputId, previewId, clearBtnId, onCustomArtChange) {
    const dropZone = document.getElementById(dropZoneId);
    const fileInput = document.getElementById(fileInputId);
    const urlInput = document.getElementById(urlInputId);
    const preview = document.getElementById(previewId);
    const clearBtn = document.getElementById(clearBtnId);
    if (!dropZone || !fileInput || !urlInput || !preview)
        return;
    const syncClear = () => {
        if (!clearBtn)
            return;
        clearBtn.hidden = urlInput.value.trim() === "" && !fileInput.files?.length;
    };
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
        syncClear();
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
        const file = e.dataTransfer?.files[0];
        if (file && file.type.startsWith("image/")) {
            assignFile(file);
            return;
        }
        const droppedUrl = e.dataTransfer?.getData("text/uri-list") || e.dataTransfer?.getData("text/plain") || "";
        if (droppedUrl.startsWith("http")) {
            fileInput.value = "";
            urlInput.value = droppedUrl.trim();
            showPreview(droppedUrl.trim());
            syncClear();
            onCustomArtChange();
        }
    });
    urlInput.addEventListener("paste", (e) => {
        const file = e.clipboardData?.files[0];
        if (file && file.type.startsWith("image/")) {
            e.preventDefault();
            assignFile(file);
        }
    });
    fileInput.addEventListener("change", () => {
        const file = fileInput.files?.[0];
        if (file) {
            urlInput.value = "";
            showPreview(URL.createObjectURL(file));
        }
        syncClear();
        onCustomArtChange();
    });
    urlInput.addEventListener("input", () => {
        const url = urlInput.value.trim();
        if (url.startsWith("http")) {
            fileInput.value = "";
            showPreview(url);
        }
        else if (!fileInput.files?.length) {
            preview.hidden = true;
        }
        syncClear();
        onCustomArtChange();
    });
    clearBtn?.addEventListener("click", () => {
        urlInput.value = "";
        fileInput.value = "";
        preview.hidden = true;
        preview.removeAttribute("src");
        syncClear();
        onCustomArtChange();
    });
    syncClear();
}
export function initImageZones(callbacks) {
    setupImageZone("cover-drop", "cover-file", "cover-url", "cover-preview", "cover-clear", callbacks.onCustomArtChange);
    setupImageZone("album-drop", "album-file", "album-url", "album-preview", "album-clear", callbacks.onCustomArtChange);
    const audioInput = document.getElementById("audio-file");
    const audioFilename = document.getElementById("audio-filename");
    const audioClearBtn = document.getElementById("audio-clear");
    const syncAudioClear = () => {
        if (audioClearBtn) {
            audioClearBtn.hidden = !audioInput?.files?.length;
        }
    };
    const clearAudioInput = () => {
        if (audioInput && audioInput.value !== "") {
            audioInput.value = "";
        }
        if (audioFilename) {
            audioFilename.textContent = "No file selected";
        }
        syncAudioClear();
    };
    audioInput?.addEventListener("change", () => {
        const file = audioInput.files?.[0] ?? null;
        if (audioFilename) {
            audioFilename.textContent = file ? file.name : "No file selected";
        }
        syncAudioClear();
        callbacks.onLocalAudioChange(file);
    });
    audioClearBtn?.addEventListener("click", () => {
        clearAudioInput();
        callbacks.onLocalAudioChange(null);
    });
    syncAudioClear();
    return { syncAudioClear, clearAudioInput };
}
export async function tryFetchImageInBrowser(url, filename, signal) {
    if (!url)
        return null;
    try {
        const res = await fetch(url, { mode: "cors", credentials: "omit", signal });
        if (res.ok) {
            const blob = await res.blob();
            if (blob.type.startsWith("image/") && blob.size > 100) {
                return new File([blob], filename, { type: blob.type });
            }
        }
    }
    catch {
        // Server-side fetch handles CORS-blocked artwork.
    }
    return null;
}
