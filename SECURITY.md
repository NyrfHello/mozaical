# Security Policy

## Supported Versions

**mozaical** is a single-branch PHP web app that can be run locally (`php -S localhost:8000`) or self-hosted on a web server. Only the latest commit on `main` receives security fixes.

Because mozaical invokes `yt-dlp`, `ffmpeg`, and `ffprobe` and does not ship built-in authentication, rate limiting, or network sandboxing, **do not deploy it to the public internet without following the Public Hosting Checklist below.**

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
- **Track link restrictions:** `convert.php` validates input links with `isPublicHttpUrl()`, restricts hosts to YouTube and Apple Music (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `music.youtube.com`, `youtu.be`, `music.apple.com`), and restricts `yt-dlp` to `--use-extractors "youtube,youtube:search,YoutubeYtBe"`.
- **Upload & media processing:** Uploaded audio extensions are normalized to an allowlist (falling back to `.audio`), `move_uploaded_file()` failures are handled, containers are checked with `ffprobe` (blocking playlist/concat demuxers such as `hls` and `ffconcat`), images must pass `getimagesize()`, and `ffmpeg` inputs are constrained with `-protocol_whitelist file,pipe`.
- **Format allowlist & cleanup:** Export formats are strictly allowlisted (`wav`, `flac`, `m4a`), shell arguments are escaped with `escapeshellarg()`, and per-job temporary folders in `temp_downloads/` are deleted after conversion.
- **Client-side safety:** Download history in `js/history.js` renders entries with `textContent` (no `innerHTML`) and stores only basic metadata in browser `localStorage`.

## Public Hosting Checklist

Before exposing mozaical on a website, configure these controls at the web server, container, or network layer:

- **Production server (not `php -S`):** Run PHP-FPM behind Nginx, Caddy, or Apache with HTTPS/TLS termination. PHP's built-in development server is single-threaded and unsafe for public traffic.
- **Block internal paths:** Deny direct HTTP access to `php/`, `temp_downloads/`, `tests/`, `docs/`, `.git/`, and `.env*` (only serve `index.html`, `style.css`, `js/`, and `convert.php`).
- **PHP & proxy hardening:** Set `display_errors = Off`, `log_errors = On`, `expose_php = Off`, and explicit upload/timeout/memory limits (for example `upload_max_filesize`, `post_max_size`, `max_execution_time`, `memory_limit`, and matching reverse-proxy body/timeout limits). Add security headers such as `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, HSTS, and a tight `Content-Security-Policy` (allowing artwork image origins you intend to preview).
- **Authentication or rate limiting:** Put private deployments behind authentication (SSO, OAuth proxy, or HTTP basic auth). For public deployments, enforce per-IP rate limiting, concurrency caps, and bot/abuse protection so `yt-dlp`/`ffmpeg` jobs cannot exhaust CPU, RAM, or disk.
- **Egress isolation for `yt-dlp`:** Run the app in a container or VM with outbound firewall rules blocking loopback, RFC 1918 private ranges, link-local/cloud metadata (`169.254.169.254`), and private/transition IPv6 ranges (or route `yt-dlp` through an SSRF-filtering proxy).
- **Disk & orphan cleanup:** Run a periodic cron/systemd job to delete stale directories in `temp_downloads/` (for example older than 30 minutes), because killed or timed-out PHP processes cannot run `cleanupDir()`.
- **Least privilege & secrets:** Run PHP-FPM as a non-root user with write access only to `temp_downloads/`. Never commit `.env` files or API credentials (ignored via `.gitignore`).
- **Legal & abuse compliance:** Hosting a third-party audio download service publicly carries copyright and platform Terms of Service obligations; review applicable laws and publish an abuse/takedown contact if the site is public.

## Built-in Limitations

- **No built-in authentication, CSRF tokens, or rate limiting.**
- **`yt-dlp` network access:** `yt-dlp` resolves DNS and follows redirects outside PHP's `fetchUrlBytes()` checks. Do not widen the link host allowlist without network egress isolation.
- **No per-user quota or queue:** Concurrent conversions spawn `yt-dlp` and `ffmpeg` directly inside request workers.
