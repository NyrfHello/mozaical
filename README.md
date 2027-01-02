# mozaical

A small in-development PHP web app for searching songs, attaching custom metadata and artwork, and exporting audio files as **WAV**, **FLAC**, or **M4A**.

The UI uses a dark Spotify/Stay-style shell: a collapsible left sidebar with metadata and download history, a searchable results area, and a fixed action bar that mirrors the selected track and format controls.

## Features

- **Music search (8 per page):** Toggle between **YouTube** and **Spotify** (UI label backed by the free, no-key **iTunes Search API** under the hood, since Spotify's Web API requires an active Premium account for requests).
- **Pagination:** Step through results with **Previous** and **Next** buttons (up to 25 pages on iTunes and 10 pages on YouTube).
- **Automatic metadata and cover art:**
  - **iTunes picks:** Uses exact title, artist, album, and 1000x1000 cover art (normalized to 1024x1024 PNG), then fetches matching audio from YouTube via `yt-dlp`.
  - **YouTube picks:** Pulls title and artist from `yt-dlp` metadata when present, or parses `Artist - Title` (falling back to the channel name and stripping upload tags like `(Official Video)` or `Topic`). Uses the YouTube thumbnail center-cropped to 1024x1024 PNG when no custom image is set.
  - **Local audio uploads:** Supports `.wav`, `.flac`, `.m4a`, and other common `ffmpeg`-supported audio formats (`.mp3`, `.ogg`, `.opus`, `.aac`, `.webm`, `.mp4`, `.aiff`, `.wma`), validated with `ffprobe`. Uses the filename as the title and `mozaical` as the artist when those fields are blank.
- **Optional overrides:** Collapsible **Custom metadata & artwork** section in the left sidebar (open by default) lets you override song title, artist name, cover image, or album image via URL, drag and drop, clipboard paste, or file upload.
- **Format conversion:** Exports **WAV** (16-bit PCM with ID3v2.3 tags), **FLAC**, or **M4A** (256 kbps AAC) using `ffmpeg`, then cleans up temporary files in `temp_downloads/`.
- **Download history:** Successful conversions are saved in browser `localStorage` (last 20 entries) and listed in the left sidebar with title, artist, format, and time; use **Clear** to empty it. On desktop the sidebar can collapse into a narrow icon rail for quick access to metadata and history; on mobile the sidebar opens as a drawer.

## Requirements

- **PHP** (with `curl`, `json`, and `mbstring` extensions)
- **yt-dlp** (with a JS runtime such as `deno` if required by YouTube)
- **ffmpeg** (including `ffprobe`)

## Run Locally

```bash
cd mozaical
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
| `index.html` | Stay/Spotify shell markup: sidebar, topbar search, results, and action bar |
| `style.css` | Dark shell theme, design tokens, and responsive drawer/action-bar rules |
| `js/image-zones.js` | Image drag/drop/paste/URL previews and local audio filename display |
| `js/search.js` | Search, pagination, result selection, fallback cover preview, and action-bar sync |
| `js/convert.js` | Form submission to `convert.php`, file download handling, and download-history event |
| `js/history.js` | localStorage-backed download history rendering and clear action |
| `js/shell.js` | Mobile sidebar drawer toggle and collapsible desktop sidebar rail controls |
| `tests/shell.test.mjs` | Static contract checks for shell IDs, styles, and JS wiring |
| `convert.php` | HTTP entrypoint for search, download, artwork prep, and conversion |
| `php/common.php` | Logging, JSON errors, URL and public-IP validation, duration formatting, and cleanup |
| `php/metadata.php` | Channel cleaning, YouTube title/artist parsing, and thumbnail picking |
| `php/search.php` | YouTube (`yt-dlp`) and iTunes search API handlers with pagination |
| `php/media.php` | Image download (TLS-verified, redirect-checked, 15 MB cap), PNG normalization, audio container validation, and `ffmpeg` command builder |
| `SECURITY.md` | Security policy, built-in protections, known limitations, and reporting instructions |
| `NOTICE` | Apache 2.0 attribution notice for mozaical |
| `.env.example` | Placeholder template left from an earlier Spotify API setup (not currently read by `convert.php`) |
| `.gitignore` | Ignores `.env`, other `.env.*` files (except `.env.example`), and `temp_downloads/` |

## Hosting on a Website

PHP's built-in server (`php -S`) is only for local development. To host mozaical on a website:

1. Run **PHP-FPM** behind a reverse proxy (**Nginx**, **Caddy**, or **Apache**) with HTTPS enabled.
2. Expose only `index.html`, `style.css`, `js/`, and `convert.php`; block HTTP access to `php/`, `temp_downloads/`, `tests/`, `.git/`, and `.env*`.
3. Set `display_errors = Off`, `log_errors = On`, `expose_php = Off`, and explicit upload/timeout limits in PHP and the proxy (plus a periodic cleanup job for stale `temp_downloads/` folders).
4. Add authentication (for private sites) or rate limiting and concurrency caps (for public sites), and restrict outbound network egress for `yt-dlp` to block internal/metadata IPs.

See [SECURITY.md](SECURITY.md) for the full public hosting checklist and known limitations. Note that static hosts such as **GitHub Pages** cannot run `convert.php`.

## Notes

- `convert.php` ignores global `yt-dlp` user config so broken player-client settings do not block downloads, and restricts links to YouTube and Apple Music URLs. Age-restricted or login-only videos are not supported without cookies.
- Only `title`, `artist`, `album`, and front cover artwork are tagged right now (not year, genre, track number, or lyrics).
- Audio from iTunes search picks is matched against the top YouTube result for `artist - title`, which can occasionally pick a music video or live version. Use the **YouTube** tab when you want a specific upload.
- Publicly hosting a YouTube/audio downloader involves copyright and platform Terms of Service considerations — verify what applies in your jurisdiction before opening it to the public.

## Security

See [SECURITY.md](SECURITY.md) for the public hosting checklist, built-in protections, known limitations, and how to report vulnerabilities.

## License

Created by **Nell** and **Gery**. Distributed under the Apache License, Version 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
