import { tryFetchImageInBrowser } from "./image-zones.js";
import { showToast } from "./toast.js";
import type { AudioFormat, HistoryEntry, SelectedTrack } from "./types.js";

const FORMAT_KEY = "mozaical.format";
const DEFAULT_PROCESS_TEXT = "Convert & download";

function sanitizeFilenamePart(raw: string): string {
  return raw
    .replace(/[^\p{L}\p{N}_\s\-\.\(\)\[\]]/gu, "")
    .replace(/\s+/g, " ")
    .replace(/^[ .]+|[ .]+$/g, "");
}

function getSelectedFormat(): AudioFormat {
  const checked = document.querySelector<HTMLInputElement>('input[name="format"]:checked');
  if (checked?.value === "flac" || checked?.value === "m4a" || checked?.value === "wav") {
    return checked.value;
  }
  return "wav";
}

export function initConvert(getSelectedTrack: () => SelectedTrack): void {
  const form = document.getElementById("music-form") as HTMLFormElement | null;
  const processBtn = document.getElementById("process-btn") as HTMLButtonElement | null;
  const cancelBtn = document.getElementById("cancel-btn") as HTMLButtonElement | null;
  const outputFilenamePreview = document.getElementById("output-filename-preview");
  const formatRadios = document.querySelectorAll<HTMLInputElement>('input[name="format"]');
  const songTitleInput = document.getElementById("song-title") as HTMLInputElement | null;
  const audioFileInput = document.getElementById("audio-file") as HTMLInputElement | null;
  if (!form || !processBtn) return;

  let activeConvertController: AbortController | null = null;
  let resetProcessTimer: ReturnType<typeof setTimeout> | null = null;

  const syncFilenamePreview = (): void => {
    if (!outputFilenamePreview) return;
    const songTitle = songTitleInput?.value.trim() || "";
    const audioFile = audioFileInput?.files?.[0];
    const selected = getSelectedTrack();
    const selectedTitle = !audioFile ? selected.title.trim() : "";
    const localTitle = audioFile ? audioFile.name.replace(/\.[^.]+$/, "") : "";
    const rawTitle = songTitle || selectedTitle || localTitle;
    if (!rawTitle) {
      outputFilenamePreview.hidden = true;
      outputFilenamePreview.textContent = "";
      return;
    }
    const filename = `${sanitizeFilenamePart(rawTitle) || "audio"}.${getSelectedFormat()}`;
    outputFilenamePreview.textContent = filename;
    outputFilenamePreview.title = `Output file: ${filename}`;
    outputFilenamePreview.hidden = false;
  };

  let savedFormat = "";
  try {
    savedFormat = localStorage.getItem(FORMAT_KEY) || "";
  } catch {
    // Ignore storage errors.
  }
  if (savedFormat === "wav" || savedFormat === "flac" || savedFormat === "m4a") {
    formatRadios.forEach((radio) => {
      radio.checked = radio.value === savedFormat;
    });
  }
  formatRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      try {
        localStorage.setItem(FORMAT_KEY, getSelectedFormat());
      } catch {
        // Ignore storage errors.
      }
      syncFilenamePreview();
    });
  });

  songTitleInput?.addEventListener("input", syncFilenamePreview);
  document.addEventListener("mozaical:selection-change", syncFilenamePreview);
  syncFilenamePreview();

  cancelBtn?.addEventListener("click", () => {
    activeConvertController?.abort();
  });

  form.addEventListener("submit", async (e: SubmitEvent) => {
    e.preventDefault();
    if (activeConvertController) return;

    const link = (document.getElementById("music-link") as HTMLInputElement).value.trim();
    const songTitle = songTitleInput?.value.trim() || "";
    const artistName = (document.getElementById("artist-name") as HTMLInputElement).value.trim();
    const albumName = (document.getElementById("album-name") as HTMLInputElement).value.trim();
    const trackYear = (document.getElementById("track-year") as HTMLInputElement | null)?.value.trim() || "";
    const trackGenre = (document.getElementById("track-genre") as HTMLInputElement | null)?.value.trim() || "";
    const coverUrl = (document.getElementById("cover-url") as HTMLInputElement).value.trim();
    const albumUrl = (document.getElementById("album-url") as HTMLInputElement).value.trim();
    let coverFile: File | null =
      (document.getElementById("cover-file") as HTMLInputElement).files?.[0] ?? null;
    let albumFile: File | null =
      (document.getElementById("album-file") as HTMLInputElement).files?.[0] ?? null;
    const audioFile = audioFileInput?.files?.[0] ?? null;
    const format = getSelectedFormat();
    const selected = getSelectedTrack();

    if (!link && !audioFile) {
      showToast("Search and pick a song or upload a local audio file first.", "error");
      return;
    }

    if (trackYear && !/^\d{4}$/.test(trackYear)) {
      showToast("Year must be a 4-digit number (e.g. 2024).", "error");
      return;
    }

    if (resetProcessTimer) {
      clearTimeout(resetProcessTimer);
      resetProcessTimer = null;
    }
    document.dispatchEvent(new Event("mozaical:convert-start"));
    const controller = new AbortController();
    activeConvertController = controller;
    processBtn.disabled = true;
    processBtn.textContent = `Converting to .${format.toUpperCase()}...`;
    if (cancelBtn) cancelBtn.hidden = false;

    try {
      if (!coverFile && coverUrl) {
        coverFile = await tryFetchImageInBrowser(coverUrl, "cover_browser_img", controller.signal);
      }
      if (!albumFile && albumUrl) {
        albumFile = await tryFetchImageInBrowser(albumUrl, "album_browser_img", controller.signal);
      }
      if (controller.signal.aborted) {
        const abortErr = new Error("Aborted");
        abortErr.name = "AbortError";
        throw abortErr;
      }

      const formData = new FormData();
      formData.append("link", audioFile ? "" : link);
      formData.append("song_title", songTitle);
      formData.append("artist_name", artistName);
      if (albumName) formData.append("album_name", albumName);
      if (trackYear) formData.append("year", trackYear);
      if (trackGenre) formData.append("genre", trackGenre);
      formData.append("audio_format", format);
      formData.append("cover_url", coverUrl);
      formData.append("album_url", albumUrl);
      if (
        !audioFile &&
        selected.source === "itunes" &&
        selected.thumbnail &&
        !coverFile &&
        !coverUrl &&
        !albumFile &&
        !albumUrl
      ) {
        formData.append("fallback_cover_url", selected.thumbnail);
      }
      if (coverFile) formData.append("cover_file", coverFile);
      if (albumFile) formData.append("album_file", albumFile);
      if (audioFile) formData.append("audio_file", audioFile);

      const response = await fetch("convert.php", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        let errMsg = "Conversion failed";
        try {
          const err = (await response.json()) as { detail?: string };
          if (err.detail) errMsg = err.detail;
        } catch {
          // Keep default error message when response is not JSON.
        }
        throw new Error(errMsg);
      }

      const disposition = response.headers.get("Content-Disposition");
      let filename = `audio.${format}`;
      if (disposition) {
        const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
        if (utf8Match?.[1]) {
          filename = decodeURIComponent(utf8Match[1]);
        } else {
          const standardMatch = disposition.match(/filename="([^"]+)"/i);
          if (standardMatch?.[1]) {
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

      const previewEl = document.getElementById("cover-preview");
      const previewSrc = previewEl && !previewEl.hidden ? previewEl.getAttribute("src") || "" : "";
      const thumbnailCandidate = /^https?:\/\//i.test(previewSrc)
        ? previewSrc
        : !audioFile
          ? selected.thumbnail
          : "";
      const selectedTitle = !audioFile ? selected.title.trim() : "";
      const selectedArtist = !audioFile ? selected.artist.trim() : "";
      const localTitle = audioFile ? audioFile.name.replace(/\.[^.]+$/, "") : "";

      document.dispatchEvent(
        new CustomEvent<Partial<HistoryEntry>>("mozaical:download", {
          detail: {
            title: songTitle || selectedTitle || localTitle || filename.replace(/\.[^.]+$/, ""),
            artist: artistName || selectedArtist || (audioFile ? "Local upload" : ""),
            album: albumName,
            year: trackYear,
            genre: trackGenre,
            format,
            filename,
            source: audioFile
              ? "local"
              : selected.source === "itunes"
                ? "spotify"
                : selected.source === "youtube"
                  ? "youtube"
                  : "link",
            thumbnail: /^https?:\/\//i.test(thumbnailCandidate) ? thumbnailCandidate : "",
          },
        })
      );

      showToast(`Downloaded ${filename}`, "success");
      processBtn.textContent = "Downloaded!";
      resetProcessTimer = setTimeout(() => {
        resetProcessTimer = null;
        if (!activeConvertController) {
          processBtn.textContent = DEFAULT_PROCESS_TEXT;
        }
      }, 2500);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        showToast("Conversion canceled.", "info");
      } else {
        const message = err instanceof Error ? err.message : "Conversion failed.";
        showToast(`Error: ${message}`, "error");
      }
      processBtn.textContent = DEFAULT_PROCESS_TEXT;
    } finally {
      if (activeConvertController === controller) {
        activeConvertController = null;
      }
      if (cancelBtn) cancelBtn.hidden = true;
      processBtn.disabled = false;
    }
  });
}
