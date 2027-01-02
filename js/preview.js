import { showToast } from "./toast.js";
let previewAudio = null;
let activePreviewBtn = null;
export function stopPreviewAudio() {
    if (previewAudio) {
        try {
            previewAudio.pause();
        }
        catch {
            // Ignore pause errors on torn-down media elements.
        }
        previewAudio = null;
    }
    if (activePreviewBtn) {
        activePreviewBtn.classList.remove("is-playing");
        activePreviewBtn.setAttribute("aria-pressed", "false");
        const baseLabel = activePreviewBtn.getAttribute("data-title") || "track";
        activePreviewBtn.setAttribute("aria-label", `Preview ${baseLabel}`);
        activePreviewBtn = null;
    }
}
export function createPreviewSvg(kind) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", kind === "pause" ? "icon-pause" : "icon-play");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("fill", "currentColor");
    path.setAttribute("d", kind === "pause" ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M8 5v14l11-7z");
    svg.appendChild(path);
    return svg;
}
export function togglePreviewAudio(item, btn) {
    if (activePreviewBtn === btn) {
        stopPreviewAudio();
        return;
    }
    stopPreviewAudio();
    if (typeof Audio !== "function" || !item.preview_url) {
        showToast("Audio preview is unavailable in this browser.", "error");
        return;
    }
    const audio = new Audio(item.preview_url);
    previewAudio = audio;
    activePreviewBtn = btn;
    btn.classList.add("is-playing");
    btn.setAttribute("aria-pressed", "true");
    btn.setAttribute("aria-label", `Pause preview of ${item.title || item.raw_title || "track"}`);
    audio.addEventListener("ended", () => {
        if (previewAudio === audio)
            stopPreviewAudio();
    });
    audio.addEventListener("error", () => {
        if (previewAudio === audio) {
            stopPreviewAudio();
            showToast("Preview unavailable for this track.", "error");
        }
    });
    const playRes = audio.play();
    if (playRes && typeof playRes.catch === "function") {
        playRes.catch(() => {
            if (previewAudio === audio) {
                stopPreviewAudio();
                showToast("Preview could not play.", "error");
            }
        });
    }
}
export function initPreview() {
    document.addEventListener("mozaical:convert-start", stopPreviewAudio);
}
