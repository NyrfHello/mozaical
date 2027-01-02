export interface ImageZonesCallbacks {
  onCustomArtChange: () => void;
  onLocalAudioChange: (file: File | null) => void;
}

export interface ImageZonesController {
  syncAudioClear: () => void;
  clearAudioInput: () => void;
}

function setupImageZone(
  dropZoneId: string,
  fileInputId: string,
  urlInputId: string,
  previewId: string,
  clearBtnId: string,
  onCustomArtChange: () => void
): void {
  const dropZone = document.getElementById(dropZoneId);
  const fileInput = document.getElementById(fileInputId) as HTMLInputElement | null;
  const urlInput = document.getElementById(urlInputId) as HTMLInputElement | null;
  const preview = document.getElementById(previewId) as HTMLImageElement | null;
  const clearBtn = document.getElementById(clearBtnId) as HTMLButtonElement | null;
  if (!dropZone || !fileInput || !urlInput || !preview) return;

  const syncClear = (): void => {
    if (!clearBtn) return;
    clearBtn.hidden = urlInput.value.trim() === "" && !fileInput.files?.length;
  };

  const showPreview = (src: string): void => {
    preview.src = src;
    preview.hidden = false;
  };

  preview.addEventListener("error", () => {
    preview.hidden = true;
  });

  const assignFile = (file: File): void => {
    const dt = new DataTransfer();
    dt.items.add(file);
    fileInput.files = dt.files;
    urlInput.value = "";
    showPreview(URL.createObjectURL(file));
    syncClear();
    onCustomArtChange();
  };

  dropZone.addEventListener("click", () => fileInput.click());

  dropZone.addEventListener("dragover", (e: DragEvent) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("dragover");
  });

  dropZone.addEventListener("drop", (e: DragEvent) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");

    const file = e.dataTransfer?.files[0];
    if (file && file.type.startsWith("image/")) {
      assignFile(file);
      return;
    }

    const droppedUrl =
      e.dataTransfer?.getData("text/uri-list") || e.dataTransfer?.getData("text/plain") || "";
    if (droppedUrl.startsWith("http")) {
      fileInput.value = "";
      urlInput.value = droppedUrl.trim();
      showPreview(droppedUrl.trim());
      syncClear();
      onCustomArtChange();
    }
  });

  urlInput.addEventListener("paste", (e: ClipboardEvent) => {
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
    } else if (!fileInput.files?.length) {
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

export function initImageZones(callbacks: ImageZonesCallbacks): ImageZonesController {
  setupImageZone("cover-drop", "cover-file", "cover-url", "cover-preview", "cover-clear", callbacks.onCustomArtChange);
  setupImageZone("album-drop", "album-file", "album-url", "album-preview", "album-clear", callbacks.onCustomArtChange);

  const audioInput = document.getElementById("audio-file") as HTMLInputElement | null;
  const audioFilename = document.getElementById("audio-filename");
  const audioClearBtn = document.getElementById("audio-clear") as HTMLButtonElement | null;

  const syncAudioClear = (): void => {
    if (audioClearBtn) {
      audioClearBtn.hidden = !audioInput?.files?.length;
    }
  };

  const clearAudioInput = (): void => {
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

export async function tryFetchImageInBrowser(
  url: string,
  filename: string,
  signal?: AbortSignal
): Promise<File | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: "cors", credentials: "omit", signal });
    if (res.ok) {
      const blob = await res.blob();
      if (blob.type.startsWith("image/") && blob.size > 100) {
        return new File([blob], filename, { type: blob.type });
      }
    }
  } catch {
    // Server-side fetch handles CORS-blocked artwork.
  }
  return null;
}
