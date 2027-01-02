#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET_DIR="${1:-$ROOT_DIR/temp_downloads}"
MAX_AGE_MINUTES="${CLEANUP_MAX_AGE_MIN:-30}"

if [[ ! "$MAX_AGE_MINUTES" =~ ^[0-9]+$ ]]; then
  echo "[mozaical-cleanup] invalid CLEANUP_MAX_AGE_MIN: $MAX_AGE_MINUTES" >&2
  exit 1
fi

if [[ ! -d "$TARGET_DIR" ]]; then
  exit 0
fi

# Safety guard: refuse anything not ending in temp_downloads
if [[ "$(basename "$TARGET_DIR")" != "temp_downloads" ]]; then
  echo "[mozaical-cleanup] refusing unexpected directory: $TARGET_DIR" >&2
  exit 1
fi

while IFS= read -r -d '' job_dir; do
  if [[ -z "$(find "$job_dir" -mmin -"$MAX_AGE_MINUTES" -print -quit)" ]]; then
    rm -rf -- "$job_dir"
  fi
done < <(find "$TARGET_DIR" -mindepth 1 -maxdepth 1 -type d -name 'job_*' -mmin +"$MAX_AGE_MINUTES" -print0)
