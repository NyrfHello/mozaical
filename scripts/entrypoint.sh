#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/var/www/mozaical"
mkdir -p "$APP_DIR/temp_downloads" "$APP_DIR/data"
chown -R www-data:www-data "$APP_DIR/temp_downloads" "$APP_DIR/data"

# Initialize anonymous SQLite counter schema
python3 "$APP_DIR/scripts/stats.py" init >/dev/null
chown www-data:www-data "$APP_DIR/data"/stats.db* 2>/dev/null || true

# Background cleanup loop for orphaned temp_downloads/job_* folders
(
  while true; do
    "$APP_DIR/scripts/cleanup.sh" "$APP_DIR/temp_downloads" || true
    sleep 600
  done
) &
CLEANUP_PID=$!

php-fpm -F &
PHPFPM_PID=$!
/usr/local/bin/mozaical-rate-limiter &
LIMITER_PID=$!

cleanup_procs() {
  kill "${NGINX_PID:-}" "${LIMITER_PID:-}" "${PHPFPM_PID:-}" "${CLEANUP_PID:-}" 2>/dev/null || true
  wait "${NGINX_PID:-}" "${LIMITER_PID:-}" "${PHPFPM_PID:-}" "${CLEANUP_PID:-}" 2>/dev/null || true
}
trap cleanup_procs EXIT INT TERM

nginx -g "daemon off;" &
NGINX_PID=$!

wait -n "$NGINX_PID" "$LIMITER_PID" "$PHPFPM_PID"

