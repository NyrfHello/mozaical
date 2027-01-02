#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PHP_PORT="${PHP_PORT:-8001}"
PUBLIC_PORT="${PUBLIC_PORT:-8000}"
LIMITER_BIN="$ROOT_DIR/rate-limiter/target/release/mozaical-rate-limiter"

mkdir -p "$ROOT_DIR/temp_downloads" "$ROOT_DIR/data"
python3 "$ROOT_DIR/scripts/stats.py" init >/dev/null

if [[ ! -x "$LIMITER_BIN" ]]; then
  echo "[mozaical] Building Rust rate limiter..."
  (cd "$ROOT_DIR/rate-limiter" && cargo build --release)
fi

PHP_CLI_SERVER_WORKERS=4 php -d upload_max_filesize=200M -d post_max_size=210M -S "127.0.0.1:$PHP_PORT" -t "$ROOT_DIR" &
PHP_PID=$!

cleanup() {
  kill "${LIMITER_PID:-}" "$PHP_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "[mozaical] PHP backend on http://127.0.0.1:$PHP_PORT"
echo "[mozaical] Rate-limited entrypoint on http://127.0.0.1:$PUBLIC_PORT"
LISTEN_ADDR="127.0.0.1:$PUBLIC_PORT" \
UPSTREAM_ADDR="127.0.0.1:$PHP_PORT" \
TRUST_PROXY_HEADERS=false \
"$LIMITER_BIN" &
LIMITER_PID=$!

wait -n "$LIMITER_PID" "$PHP_PID"
