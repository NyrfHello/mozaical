// Submit selected track or local audio file to convert.php and download result
const form = document.getElementById("music-form");
const processBtn = document.getElementById("process-btn");

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const link = document.getElementById("music-link").value.trim();
  const songTitle = document.getElementById("song-title").value.trim();
  const artistName = document.getElementById("artist-name").value.trim();
  const coverUrl = document.getElementById("cover-url").value.trim();
  const albumUrl = document.getElementById("album-url").value.trim();
  let coverFile = document.getElementById("cover-file").files[0];
  let albumFile = document.getElementById("album-file").files[0];
  const audioFile = document.getElementById("audio-file").files[0];
  const format = document.querySelector('input[name="format"]:checked').value;

  if (!link && !audioFile) {
    alert("Please search and pick a song or select a local audio file first.");
    return;
  }

  const originalText = processBtn.textContent;
  processBtn.disabled = true;
  processBtn.textContent = `Converting to .${format.toUpperCase()}...`;

  try {
    if (!coverFile && coverUrl) {
      coverFile = await tryFetchImageInBrowser(coverUrl, "cover_browser_img");
    }
    if (!albumFile && albumUrl) {
      albumFile = await tryFetchImageInBrowser(albumUrl, "album_browser_img");
    }

    const albumName = albumNameInput.value.trim();
    const formData = new FormData();
    formData.append("link", audioFile ? "" : link);
    formData.append("song_title", songTitle);
    formData.append("artist_name", artistName);
    if (!audioFile && albumName) formData.append("album_name", albumName);
    formData.append("audio_format", format);
    formData.append("cover_url", coverUrl);
    formData.append("album_url", albumUrl);
    if (!audioFile && selectedSource === "itunes" && selectedThumbnail && !coverFile && !coverUrl && !albumFile && !albumUrl) {
      formData.append("fallback_cover_url", selectedThumbnail);
    }
    if (coverFile) formData.append("cover_file", coverFile);
    if (albumFile) formData.append("album_file", albumFile);
    if (audioFile) formData.append("audio_file", audioFile);

    const response = await fetch("convert.php", {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      let errMsg = "Conversion failed";
      try {
        const err = await response.json();
        if (err.detail) errMsg = err.detail;
      } catch (_) {}
      throw new Error(errMsg);
    }

    const disposition = response.headers.get("Content-Disposition");
    let filename = `audio.${format}`;

    if (disposition) {
      const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      if (utf8Match && utf8Match[1]) {
        filename = decodeURIComponent(utf8Match[1]);
      } else {
        const standardMatch = disposition.match(/filename="([^"]+)"/i);
        if (standardMatch && standardMatch[1]) {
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
      : !audioFile && typeof selectedThumbnail === "string"
        ? selectedThumbnail
        : "";
    const selectedTitle =
      !audioFile && typeof selectedResultTitle === "string" ? selectedResultTitle.trim() : "";
    const selectedArtist =
      !audioFile && typeof selectedResultArtist === "string" ? selectedResultArtist.trim() : "";
    const localTitle = audioFile ? audioFile.name.replace(/\.[^.]+$/, "") : "";
    document.dispatchEvent(
      new CustomEvent("mozaical:download", {
        detail: {
          title: songTitle || selectedTitle || localTitle || filename.replace(/\.[^.]+$/, ""),
          artist: artistName || selectedArtist || (audioFile ? "Local upload" : ""),
          format,
          filename,
          source: audioFile
            ? "local"
            : selectedSource === "itunes"
              ? "spotify"
              : selectedSource === "youtube"
                ? "youtube"
                : "link",
          thumbnail: /^https?:\/\//i.test(thumbnailCandidate) ? thumbnailCandidate : "",
        },
      })
    );

    processBtn.textContent = "Downloaded!";
    setTimeout(() => {
      processBtn.textContent = originalText;
    }, 2500);
  } catch (error) {
    alert(`Error: ${error.message}`);
    processBtn.textContent = originalText;
  } finally {
    processBtn.disabled = false;
  }
});
