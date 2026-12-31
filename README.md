# mozaical (linktomusic)

A small in-development PHP web app for searching songs, attaching custom metadata and artwork, and exporting audio files as **WAV**, **FLAC**, or **M4A**.

> Still in development: `index.html` links to `style.css`, which is not included in the repo yet, so the UI renders as plain HTML for now.

## Features

- **Music search (8 per page):** Toggle between **YouTube** and **Spotify** (UI label backed by the free, no-key **iTunes Search API** under the hood, since Spotify's Web API requires an active Premium account for requests).
- **Pagination:** Step through results with **Previous** and **Next** buttons (up to 25 pages on iTunes and 10 pages on YouTube).
- **Automatic metadata and cover art:**
  - **iTunes picks:** Uses exact title, artist, album, and 1000x1000 cover art (normalized to 1024x1024 PNG), then fetches matching audio from YouTube via `yt-dlp`.
  - **YouTube picks:** Pulls title and artist from `yt-dlp` metadata when present, or parses `Artist - Title` (falling back to the channel name and stripping upload tags like `(Official Video)` or `Topic`). Uses the YouTube thumbnail center-cropped to 1024x1024 PNG when no custom image is set.
  - **Local audio uploads:** Supports `.wav`, `.flac`, and `.m4a` files. Uses the filename as the title and `LinkToMusic` as the artist when those fields are blank.
- **Optional overrides:** Collapsible **Custom title, artist & artwork (Optional)** dropdown lets you override song title, artist name, cover image, or album image via URL, drag and drop, clipboard paste, or file upload.
- **Format conversion:** Exports **WAV** (16-bit PCM with ID3v2.3 tags), **FLAC**, or **M4A** (256 kbps AAC) using `ffmpeg`, then cleans up temporary files in `temp_downloads/`.

## Requirements

- **PHP** (with `curl`, `json`, `mbstring`, and `posix` extensions)
- **yt-dlp** (with a JS runtime such as `deno` if required by YouTube)
- **ffmpeg**

## Run Locally

```bash
cd linktomusic
php -S localhost:8000
```

Open `http://localhost:8000` in your browser. Press `Ctrl+C` in the terminal to stop the server.

If you upload large local audio files and hit PHP upload limits, run:

```bash
php -d upload_max_filesize=200M -d post_max_size=210M -S localhost:8000
```

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Main form, search toggle, pagination, and optional metadata dropdown |
| `script.js` | Search, pagination, image drag/drop/paste previews, and form submission |
| `convert.php` | Search endpoint (YouTube and iTunes), `yt-dlp` download, image normalization, and `ffmpeg` conversion |
| `.env.example` | Placeholder template left from an earlier Spotify API setup (not currently read by `convert.php`) |
| `.gitignore` | Ignores `.env`, other `.env.*` files (except `.env.example`), and `temp_downloads/` |

## Notes

- `convert.php` ignores global `yt-dlp` user config so broken player-client settings do not block downloads. Age-restricted or login-only videos are not supported without cookies.
- Only `title`, `artist`, `album`, and front cover artwork are tagged right now (not year, genre, track number, or lyrics).
- Audio from iTunes search picks is matched against the top YouTube result for `artist - title`, which can occasionally pick a music video or live version. Use the **YouTube** tab when you want a specific upload.
- GitHub Pages only serves static files, so `convert.php` cannot run there.

## License

Distributed under the MIT License. See [LICENSE](LICENSE).
