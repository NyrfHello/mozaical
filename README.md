# mozaical

A small in-development PHP web app for searching songs, attaching custom metadata and artwork, and exporting audio files as **WAV**, **FLAC**, or **M4A**.

The UI uses a dark/light toggleable Spotify/Stay-style shell with a Signal Vermilion accent and fractured-note mosaic logo: a collapsible left sidebar with metadata and download history, a searchable results area, and a fixed action bar that mirrors the selected track and format controls.

## Features

- **Music search (8 per page):** Toggle between **YouTube** (via `scripts/yt_helper.py` using the `yt_dlp` Python library) and **Spotify** (UI label backed by the free, no-key **iTunes Search API** under the hood, since Spotify's Web API requires an active Premium account for requests).
- **30-second audio previews:** Play/pause preview clips directly on iTunes/Spotify search results when provided by the iTunes API.
- **Pagination:** Step through results with **Previous** and **Next** buttons (up to 25 pages on iTunes and 10 pages on YouTube).
- **Search history & keyboard polish:** Last 10 searches persist in `localStorage` with substring filtering, per-item `×` removal, draft-preserving `ArrowDown`/`ArrowUp` cycling, `Escape` restore, and `/` to focus the search bar.
- **Automatic metadata and cover art:**
  - **iTunes picks:** Uses exact title, artist, album, year, genre, and 1000x1000 cover art (normalized to 1024x1024 PNG), then fetches matching audio from YouTube via `scripts/yt_helper.py`.
  - **YouTube picks:** Pulls title, artist, album, year, and genre from `yt_dlp` metadata when present, or parses `Artist - Title` (falling back to the channel name and stripping upload tags like `(Official Video)` or `Topic`). Uses the YouTube thumbnail center-cropped to 1024x1024 PNG when no custom image is set.
  - **Local audio uploads:** Supports `.wav`, `.flac`, `.m4a`, and other common `ffmpeg`-supported audio formats (`.mp3`, `.ogg`, `.opus`, `.aac`, `.webm`, `.mp4`, `.aiff`, `.wma`), validated with `ffprobe`. Uses the filename as the title and `mozaical` as the artist when those fields are blank.
- **Metadata & artwork overrides:** Collapsible **Custom metadata & artwork** section in the left sidebar (open by default) lets you edit song title, artist, album, optional 4-digit year, and genre, and override cover or album images via URL, drag and drop, clipboard paste, or file upload — with one-click clear (`×`) buttons for cover, album, local audio, and search.
- **Cancelable format conversion:** Exports **WAV** (16-bit PCM with ID3v2.3 tags), **FLAC**, or **M4A** (256 kbps AAC) using `ffmpeg`, with a live output filename preview, inline toast notifications, `AbortController` cancellation, and automatic shutdown + periodic cleanup in `temp_downloads/`.
- **Download history:** Successful conversions are saved in browser `localStorage` (last 20 entries; 5 shown by default with **View +N more** / **Show less**). Click any entry to reload its metadata/search for re-export in another format, remove items individually with `×`, or use **Clear** to empty the list.
- **Preferences & themes:** Remembers last-used format, search source, dark/light theme, and collapsed sidebar state in `localStorage`. On desktop the sidebar collapses into a narrow icon rail; on mobile it opens as a drawer.
- **Anonymous download counts:** SQLite (`data/stats.db`) tracks daily aggregate counts by `(downloaded_on, format, source)` only — never song names, artists, URLs, filenames, or IP addresses.

## Requirements

- **PHP** (with `curl`, `json`, and `mbstring` extensions)
- **Python 3** (with `yt-dlp` package installed; optional JS runtime such as `deno` if required by YouTube)
- **ffmpeg** (including `ffprobe`)
- **Rust / Cargo** (optional locally; built automatically inside Docker) for the zero-dependency rate-limiter proxy
- **Node.js / npm** (only when editing `src/*.ts` frontend TypeScript or running `npm test`; compiled `js/*.js` files are checked in)

## Run Locally

```bash
cd mozaical
php -S localhost:8000
```

Or run with the Rust rate limiter in front of PHP:

```bash
./scripts/start-local.sh
```

Open `http://localhost:8000` in your browser. Press `Ctrl+C` in the terminal to stop the server.

Check anonymous aggregate download counts (no song names, URLs, or IPs are stored):

```bash
curl http://localhost:8000/convert.php?action=stats
# or:
python3 scripts/stats.py summary
```

If you upload large local audio files and hit PHP upload limits, run:

```bash
php -d upload_max_filesize=200M -d post_max_size=210M -S localhost:8000
```

## Development & Tests

```bash
npm run typecheck   # strict tsc --noEmit on src/*.ts
npm run build       # compile src/*.ts -> js/*.js
npm test            # shell, contract, and safety checks
cd rate-limiter && cargo test
```

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Stay/Spotify shell markup: sidebar, topbar search, results, and action bar |
| `style.css` | Dark shell theme, design tokens, and responsive drawer/action-bar rules |
| `style-light.css` | Light theme variable overrides toggled via the topbar button |
| `logo.svg` / `favicon.svg` | Fractured eighth-note mosaic logo and adaptive favicon |
| `src/*.ts` | Strict TypeScript ES module sources (compiled to `js/*.js` via `npm run build`) |
| `js/*.js` | Compiled ES module browser scripts loaded from `js/main.js` |
| `package.json` / `tsconfig.json` | TypeScript toolchain (`typescript` devDependency only, zero bundler) |
| `tests/shell.test.mjs` | Static contract checks for shell IDs, styles, and JS wiring |
| `convert.php` | HTTP entrypoint for search, stats, download, artwork prep, and conversion |
| `php/common.php` | Logging, JSON errors, URL and public-IP validation, duration formatting, and cleanup |
| `php/metadata.php` | Channel cleaning, YouTube title/artist parsing, and thumbnail picking |
| `php/search.php` | YouTube (via `scripts/yt_helper.py`) and iTunes search API handlers with pagination |
| `php/media.php` | Image download (TLS-verified, redirect-checked, 15 MB cap), PNG normalization, audio container validation, and `ffmpeg` command builder |
| `scripts/yt_helper.py` | Python `yt_dlp` library wrapper with extractor/host/SSRF/size guards and JSON output |
| `scripts/stats.py` / `db/schema.sql` | Anonymous SQLite download counter (`format`, `source`, UTC date only — no track names) |
| `scripts/cleanup.sh` | Bash script removing stale `temp_downloads/job_*` directories |
| `scripts/entrypoint.sh` / `scripts/start-local.sh` | Container entrypoint and local rate-limited launcher |
| `rate-limiter/` | Zero-dependency Rust HTTP reverse proxy enforcing per-IP sliding-window and concurrency limits |
| `Dockerfile` / `docker-compose.yml` / `deploy/nginx.conf` | Containerized PHP-FPM + Nginx + Rust rate-limiter deployment |
| `SECURITY.md` | Security policy, built-in protections, known limitations, and reporting instructions |
| `NOTICE` | Apache 2.0 attribution notice for mozaical |
| `.env.example` | Placeholder template left from an earlier Spotify API setup (not currently read by `convert.php`) |
| `.gitignore` | Ignores `.env`, other `.env.*` files (except `.env.example`), `temp_downloads/`, `data/`, `node_modules/`, and `rate-limiter/target/` |

## Hosting on a Website

PHP's built-in server (`php -S`) is only for local development. Use the included container stack (Nginx -> Rust rate limiter -> PHP-FPM + Python `yt_dlp` + SQLite counter + periodic cleanup):

```bash
docker compose up -d --build
```

Put a TLS-terminating reverse proxy (Caddy, Cloudflare, or host Nginx) in front of port `8080`, uncomment and configure `set_real_ip_from` + `real_ip_header` in `deploy/nginx.conf` so users do not share one rate-limit bucket, and restrict outbound container egress for `yt-dlp` to block internal/metadata IPs. See [SECURITY.md](SECURITY.md) for the full checklist. Static hosts such as **GitHub Pages** cannot run `convert.php`.

## Notes

- `scripts/yt_helper.py` uses the `yt_dlp` Python library with strict extractor/host/SSRF/150 MB guards and restricts links to YouTube and Apple Music URLs. Age-restricted or login-only videos are not supported without cookies.
- `title`, `artist`, `album`, `year`, `genre`, and front cover artwork are tagged (not track number or lyrics).
- SQLite stats (`data/stats.db`) store daily aggregate counters `(downloaded_on, format, source, count)` only — never song titles, artists, URLs, filenames, or IP addresses.
- Audio from iTunes search picks is matched against the top YouTube result for `artist - title`, which can occasionally pick a music video or live version. Use the **YouTube** tab when you want a specific upload.
- Publicly hosting a YouTube/audio downloader involves copyright and platform Terms of Service considerations — verify what applies in your jurisdiction before opening it to the public.

## Security

See [SECURITY.md](SECURITY.md) for the public hosting checklist, built-in protections, known limitations, and how to report vulnerabilities.

## License

Created by **Nell** and **Gery**. Distributed under the Apache License, Version 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
