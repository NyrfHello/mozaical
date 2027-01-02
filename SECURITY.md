# Security Policy

## Supported Versions

**mozaical** is a single-branch PHP web app that can be run locally (`php -S localhost:8000`) or self-hosted on a web server. Only the latest commit on `main` receives security fixes.

Because mozaical invokes `yt_dlp`, `ffmpeg`, and `ffprobe` and does not ship built-in authentication or network sandboxing (per-IP rate limiting and concurrency caps are provided by `rate-limiter/` when running via Docker or `./scripts/start-local.sh`), **do not deploy it to the public internet without following the Public Hosting Checklist below.**

## Reporting a Vulnerability

Please **do not** open a public issue for security vulnerabilities.

Instead, report vulnerabilities privately through GitHub's private vulnerability reporting on this repository (**Security** tab -> **Advisories** -> **Report a vulnerability**). Include:

- Affected file(s) and line number(s)
- Reproduction steps or a minimal proof of concept
- Potential impact

If you deploy a fork or need an out-of-band contact, add a maintainer email address here.

## Built-in Protections

- **Same-origin API:** `convert.php` does not send wildcard `Access-Control-Allow-Origin` headers.
- **SSRF filtering & DNS pinning:** Server-side image fetches (`fetchUrlBytes()` in `php/media.php`) verify TLS certificates, allow only `http`/`https`, reject non-public IPv4/IPv6 ranges (loopback, private, link-local, CGNAT, TEST-NET, benchmarking, multicast/reserved, NAT64, 6to4, Teredo, IPv4-mapped/compatible), validate every redirect hop (max 5), pin resolved IPs via `CURLOPT_RESOLVE` for hostnames, and cap downloads at 15 MB.
- **Track link restrictions:** `convert.php` and `scripts/yt_helper.py` validate input links against public IPs and YouTube/Apple Music hosts (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `music.youtube.com`, `youtu.be`, `music.apple.com`), restrict `yt_dlp` to `allowed_extractors: ["^youtube$", "^youtube:search$", "^YoutubeYtBe$"]`, and enforce a 150 MB limit via `max_filesize`, `progress_hooks` (for fragmented HLS/DASH streams), and a post-download file-size check.
- **Rate limiting & request hardening:** `rate-limiter/` (`mozaical-rate-limiter`, zero-dependency Rust proxy) enforces per-IP sliding-window limits (default 30 searches/min, 6 conversions/min), max 2 concurrent conversions, max 64 connections, 220 MB request body cap, total header (15s) and body (120s) deadlines, `Expect: 100-continue` handling, and opt-in `TRUST_PROXY_HEADERS`. It rejects `Transfer-Encoding`, duplicate/invalid `Content-Length`, and non-origin-form/`//` targets with `400 Bad Request`.
- **Privacy-preserving stats:** `db/schema.sql` / `scripts/stats.py` upsert daily aggregate counters `(downloaded_on, format, source, count)` in SQLite — no song names, artists, URLs, filenames, or IP addresses. Read-only `summary` queries open SQLite with `?mode=ro`.
- **Subprocess safety:** `runCommandCapture()` in `php/common.php` uses `proc_open()` with an argument array (separate stdout/stderr, preventing stderr warnings from corrupting JSON), and Python scripts receive `--query=`/`--target=`/`--format=`/`--source=` flags so leading-dash values cannot confuse argument parsing.
- **Upload & media processing:** Uploaded audio extensions are normalized to an allowlist (falling back to `.audio`), `move_uploaded_file()` failures are handled, containers are checked with `ffprobe` (blocking playlist/concat demuxers such as `hls` and `ffconcat`), images must pass `getimagesize()`, and `ffmpeg` inputs are constrained with `-protocol_whitelist file,pipe`.
- **Format allowlist & cleanup:** Export formats are strictly allowlisted (`wav`, `flac`, `m4a`), shell arguments are escaped with `escapeshellarg()`, `convert.php` registers a shutdown cleanup hook, and `scripts/cleanup.sh` removes orphaned `temp_downloads/job_*` directories while checking child file mtimes so active conversions are spared.
- **Client-side safety:** Frontend modules in `src/*.ts` (compiled to `js/*.js`) render download history, search history, and toast notifications with `textContent` (no `innerHTML`), build preview SVG icons with `createElementNS`, and store only basic metadata/preferences in browser `localStorage`.

## Public Hosting Checklist

Before exposing mozaical on a website, configure these controls at the web server, container, or network layer:

- **Production server (not `php -S`):** Run PHP-FPM behind Nginx, Caddy, or Apache with HTTPS/TLS termination. PHP's built-in development server is single-threaded and unsafe for public traffic.
- **Block internal paths:** Deny direct HTTP access to `php/`, `src/`, `db/`, `scripts/`, `rate-limiter/`, `deploy/`, `temp_downloads/`, `data/`, `node_modules/`, `tests/`, `docs/`, `.git/`, and `.env*` (serve only `index.html`, `style.css`, `style-light.css`, `favicon.svg`, `logo.svg`, `js/`, and `convert.php`).
- **PHP & proxy hardening:** Set `display_errors = Off`, `log_errors = On`, `expose_php = Off`, `proxy_request_buffering on`, and explicit upload/timeout/memory limits. Add security headers such as `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, HSTS, and a tight `Content-Security-Policy` (allowing artwork/preview origins and a hash/nonce for the inline `<head>` theme script, or moving that snippet to an external file).
- **Authentication & real client IPs:** Put private deployments behind authentication (SSO, OAuth proxy, or HTTP basic auth). When running behind Caddy, Cloudflare, or another edge proxy, configure `set_real_ip_from` and `real_ip_header` in `deploy/nginx.conf` so clients do not share one rate-limit bucket (and never enable `TRUST_PROXY_HEADERS` directly to untrusted traffic).
- **Egress isolation for `yt_dlp`:** Run the container with outbound firewall rules blocking loopback, RFC 1918 private ranges, link-local/cloud metadata (`169.254.169.254`), and private/transition IPv6 ranges (or route `yt_dlp` through an SSRF-filtering proxy).
- **Disk & orphan cleanup:** `scripts/entrypoint.sh` runs `scripts/cleanup.sh` periodically to delete stale `temp_downloads/job_*` directories older than `CLEANUP_MAX_AGE_MIN` (checking child file mtimes so active jobs are not deleted).
- **Least privilege & secrets:** Run PHP-FPM as a non-root user with write access only to `temp_downloads/` and `data/`. Never commit `.env` files or API credentials (ignored via `.gitignore`).
- **Legal & abuse compliance:** Hosting a third-party audio download service publicly carries copyright and platform Terms of Service obligations; review applicable laws and publish an abuse/takedown contact if the site is public.

## Built-in Limitations

- **No built-in authentication or CSRF tokens.** (Per-IP rate limiting and concurrency caps are provided by `rate-limiter/` when running via Docker or `scripts/start-local.sh`.)
- **`yt-dlp` network access:** `yt_dlp` resolves DNS and follows redirects outside PHP's `fetchUrlBytes()` checks. Do not widen the link host allowlist without container egress isolation.
- **Orphaned temp jobs:** `convert.php` registers a shutdown cleanup hook, and `scripts/cleanup.sh` removes stale `job_*` directories after 30 minutes for hard-killed processes.
