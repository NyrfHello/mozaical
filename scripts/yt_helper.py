#!/usr/bin/env python3
"""Controlled yt-dlp wrapper for mozaical search and audio downloads."""

from __future__ import annotations

import argparse
import ipaddress
import json
import os
import re
import socket
import sys
from pathlib import Path
from urllib.parse import urlparse

import yt_dlp

ALLOWED_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
}
ALLOWED_EXTRACTORS = ["^youtube$", "^youtube:search$", "^YoutubeYtBe$"]
NON_AUDIO_EXTS = {"json", "txt", "jpg", "jpeg", "png", "webp", "avif", "part", "ytdl"}
THUMB_EXTS = {"jpg", "jpeg", "png", "webp", "avif"}
MAX_DOWNLOAD_BYTES = 150 * 1024 * 1024


class SilentLogger:
    def debug(self, msg: str) -> None:
        pass

    def info(self, msg: str) -> None:
        pass

    def warning(self, msg: str) -> None:
        pass

    def error(self, msg: str) -> None:
        pass


def is_public_ip(raw_ip: str) -> bool:
    try:
        ip = ipaddress.ip_address(raw_ip)
    except ValueError:
        return False
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped is not None or ip.sixtofour is not None or ip.teredo is not None:
            return False
        packed = ip.packed
        if packed[:12] == b"\x00\x64\xff\x9b" + b"\x00" * 8 or packed[:6] == b"\x00\x64\xff\x9b\x00\x01":
            return False
    return ip.is_global


def is_allowed_youtube_url(url: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme.lower() not in {"http", "https"}:
        return False
    host = (parsed.hostname or "").lower().rstrip(".")
    if host not in ALLOWED_HOSTS:
        return False
    try:
        infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except OSError:
        return False
    if not infos:
        return False
    return all(is_public_ip(info[4][0]) for info in infos)


def cmd_search(query: str, start: int, end: int) -> int:
    query = re.sub(r"[\x00-\x1f\x7f]+", " ", query).strip()[:200]
    if not query:
        print(json.dumps({"error": "Empty query"}), file=sys.stderr)
        return 1
    start = max(1, min(start, 90))
    end = max(start, min(end, 90))

    opts = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "extract_flat": "in_playlist",
        "playlist_items": f"{start}:{end}",
        "allowed_extractors": ALLOWED_EXTRACTORS,
        "socket_timeout": 15,
        "retries": 1,
        "logger": SilentLogger(),
    }
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(f"ytsearch{end}:{query}", download=False)
    except Exception as exc:
        print(json.dumps({"error": f"YouTube search failed: {exc}"}), file=sys.stderr)
        return 1

    entries = [e for e in (info.get("entries") or []) if isinstance(e, dict)] if isinstance(info, dict) else []
    results = []
    for item in entries:
        vid_id = str(item.get("id") or "")
        url = str(item.get("webpage_url") or item.get("url") or "")
        if not url.startswith(("http://", "https://")) and re.fullmatch(r"[A-Za-z0-9_-]{6,20}", vid_id):
            url = f"https://www.youtube.com/watch?v={vid_id}"
        thumbs = []
        for th in item.get("thumbnails") or []:
            if isinstance(th, dict) and isinstance(th.get("url"), str):
                thumbs.append({"url": th["url"], "width": int(th.get("width") or 0)})
        results.append(
            {
                "id": vid_id,
                "url": url,
                "title": str(item.get("title") or ""),
                "channel": str(item.get("channel") or item.get("uploader") or ""),
                "duration_string": str(item.get("duration_string") or ""),
                "thumbnails": thumbs,
            }
        )
    print(json.dumps({"results": results, "raw_count": len(entries)}))
    return 0


def cmd_download(target: str, out_dir: str, write_thumb: bool) -> int:
    target = target.strip()
    out_path = Path(out_dir).resolve()
    if not out_path.is_dir():
        print(json.dumps({"error": "Output directory does not exist"}), file=sys.stderr)
        return 1
    if not target.startswith("ytsearch1:") and not is_allowed_youtube_url(target):
        print(json.dumps({"error": "Disallowed download URL"}), file=sys.stderr)
        return 1

    def size_guard(d: dict) -> None:
        downloaded = int(d.get("downloaded_bytes") or 0)
        if downloaded > MAX_DOWNLOAD_BYTES:
            raise ValueError("Audio exceeds 150 MB limit")

    opts = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "format": "bestaudio/best",
        "outtmpl": str(out_path / "source.%(ext)s"),
        "writethumbnail": write_thumb,
        "allowed_extractors": ALLOWED_EXTRACTORS,
        "socket_timeout": 20,
        "retries": 2,
        "max_filesize": MAX_DOWNLOAD_BYTES,
        "progress_hooks": [size_guard],
        "logger": SilentLogger(),
    }
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(target, download=True)
    except Exception as exc:
        print(json.dumps({"error": f"Failed to download link: {exc}"}), file=sys.stderr)
        return 1

    if isinstance(info, dict) and info.get("_type") == "playlist":
        entries = [e for e in (info.get("entries") or []) if isinstance(e, dict)]
        info = entries[0] if entries else {}
    if not isinstance(info, dict):
        info = {}

    audio_path = ""
    thumb_path = ""
    for entry in sorted(out_path.glob("source.*")):
        if not entry.is_file():
            continue
        ext = entry.suffix.lstrip(".").lower()
        if not thumb_path and ext in THUMB_EXTS:
            thumb_path = str(entry)
        if not audio_path and ext not in NON_AUDIO_EXTS:
            audio_path = str(entry)

    if not audio_path:
        print(json.dumps({"error": "No audio file produced"}), file=sys.stderr)
        return 1
    if Path(audio_path).stat().st_size > MAX_DOWNLOAD_BYTES:
        Path(audio_path).unlink(missing_ok=True)
        print(json.dumps({"error": "Audio exceeds 150 MB limit"}), file=sys.stderr)
        return 1

    artist = info.get("artist") if isinstance(info.get("artist"), str) else ""
    if not artist and isinstance(info.get("artists"), list) and info["artists"] and isinstance(info["artists"][0], str):
        artist = info["artists"][0]

    year = ""
    rel_year = info.get("release_year")
    if rel_year is not None and re.fullmatch(r"\d{4}", str(rel_year)):
        year = str(rel_year)
    else:
        up_date = info.get("upload_date")
        if isinstance(up_date, str):
            m = re.match(r"^(\d{4})", up_date)
            if m:
                year = m.group(1)

    print(
        json.dumps(
            {
                "audio_path": audio_path,
                "thumb_path": thumb_path,
                "title": info.get("title") if isinstance(info.get("title"), str) else "",
                "track": info.get("track") if isinstance(info.get("track"), str) else "",
                "artist": artist,
                "channel": info.get("channel") if isinstance(info.get("channel"), str) else "",
                "uploader": info.get("uploader") if isinstance(info.get("uploader"), str) else "",
                "album": info.get("album").strip() if isinstance(info.get("album"), str) else "",
                "year": year,
                "genre": info.get("genre").strip() if isinstance(info.get("genre"), str) else "",
            }
        )
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="mozaical yt-dlp helper")
    sub = parser.add_subparsers(dest="command", required=True)

    srch = sub.add_parser("search")
    srch.add_argument("--query", required=True)
    srch.add_argument("--start", type=int, default=1)
    srch.add_argument("--end", type=int, default=9)

    dl = sub.add_parser("download")
    dl.add_argument("--target", required=True)
    dl.add_argument("--out-dir", required=True)
    dl.add_argument("--write-thumb", action="store_true")

    args = parser.parse_args()
    if args.command == "search":
        return cmd_search(args.query, args.start, args.end)
    return cmd_download(args.target, args.out_dir, args.write_thumb)


if __name__ == "__main__":
    raise SystemExit(main())
