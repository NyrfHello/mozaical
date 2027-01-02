# Contributing to mozaical

Thanks for helping improve **mozaical**! Before opening a pull request, please review [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md).

## Local Setup

1. Fork and clone the repository.
2. Make sure you have:
   - **PHP** (`curl`, `json`, `mbstring`)
   - **Python 3** (with `yt-dlp`)
   - **ffmpeg** (including `ffprobe`)
   - **Node.js / npm** (for editing `src/*.ts` and running tests)
   - **Rust / Cargo** (for editing `rate-limiter/`)
3. Install dev dependencies (TypeScript only):
   ```bash
   npm install
   ```
4. Run locally:
   ```bash
   ./scripts/start-local.sh
   # or PHP only:
   php -d upload_max_filesize=200M -d post_max_size=210M -S localhost:8000
   ```

## Editing Guidelines

- **Frontend TypeScript:** Edit files in `src/*.ts` — do **not** hand-edit `js/*.js`. Run `npm run build` to regenerate `js/*.js` and include both in your PR. Avoid `any`, `@ts-ignore`, and `innerHTML`.
- **Backend & media:** Keep SSRF/public-IP checks, `ffprobe` container validation, `-protocol_whitelist file,pipe`, and `runCommandCapture()` (`--flag=` syntax) intact.
- **Privacy:** `db/schema.sql` and `scripts/stats.py` must store **only** aggregate daily counts (`downloaded_on`, `format`, `source`, `count`) — never song titles, artists, URLs, filenames, or IP addresses.
- **Scope:** Keep changes minimal and focused. Do not commit `.env`, `temp_downloads/`, `data/`, `node_modules/`, or `rate-limiter/target/`.

## Checks Before Opening a PR

Run the checks covering the areas you changed:

```bash
npm run typecheck && npm run build && npm test
php -l convert.php php/*.php
python3 -m py_compile scripts/*.py && rm -rf scripts/__pycache__
bash -n scripts/*.sh
cd rate-limiter && cargo test && cargo build --release
```

## Commits & Pull Requests

- Use clear Conventional Commits (for example `feat(ui): ...`, `fix(security): ...`, `docs: ...`).
- Keep PRs focused and include what changed and the exact checks you ran.
- By contributing, you agree your contributions are licensed under the **Apache License, Version 2.0** (see [LICENSE](LICENSE) and [NOTICE](NOTICE)).
