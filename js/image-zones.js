// Setup drag & drop, clipboard paste, URL previews, and local audio filename display
let onCustomArtChange = () => {};
let onLocalAudioChange = () => {};

function setupImageZone(dropZoneId, fileInputId, urlInputId, previewId) {
  const dropZone = document.getElementById(dropZoneId);
  const fileInput = document.getElementById(fileInputId);
  const urlInput = document.getElementById(urlInputId);
  const preview = document.getElementById(previewId);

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

    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith("image/")) {
      assignFile(file);
      return;
    }

    const droppedUrl = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
    if (droppedUrl && droppedUrl.startsWith("http")) {
      fileInput.value = "";
      urlInput.value = droppedUrl.trim();
      showPreview(droppedUrl.trim());
      onCustomArtChange();
    }
  });

  urlInput.addEventListener("paste", (e) => {
    if (e.clipboardData && e.clipboardData.files.length > 0) {
      const file = e.clipboardData.files[0];
      if (file.type.startsWith("image/")) {
        e.preventDefault();
        assignFile(file);
      }
    }
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (file) {
      urlInput.value = "";
      showPreview(URL.createObjectURL(file));
    }
    onCustomArtChange();
  });

  urlInput.addEventListener("input", () => {
    const url = urlInput.value.trim();
    if (url.startsWith("http")) {
      fileInput.value = "";
      showPreview(url);
    } else if (!fileInput.files.length) {
      preview.hidden = true;
    }
    onCustomArtChange();
  });
}

setupImageZone("cover-drop", "cover-file", "cover-url", "cover-preview");
setupImageZone("album-drop", "album-file", "album-url", "album-preview");

const audioInput = document.getElementById("audio-file");
const audioFilename = document.getElementById("audio-filename");

audioInput.addEventListener("change", () => {
  const file = audioInput.files[0];
  audioFilename.textContent = file ? file.name : "No file selected";
  onLocalAudioChange(file || null);
});

async function tryFetchImageInBrowser(url, filename) {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: "cors", credentials: "omit" });
    if (res.ok) {
      const blob = await res.blob();
      if (blob.type.startsWith("image/") && blob.size > 100) {
        return new File([blob], filename, { type: blob.type });
      }
    }
  } catch (_) {}
  return null;
}
