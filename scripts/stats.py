#!/usr/bin/env python3
"""Anonymous SQLite download counter for mozaical.

Stores only UTC date, format, source, and daily count — never song names, URLs, or IPs.
"""

from __future__ import annotations

import argparse
from contextlib import closing
import json
import os
import sqlite3
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT_DIR / "data" / "stats.db"
SCHEMA_PATH = ROOT_DIR / "db" / "schema.sql"
ALLOWED_FORMATS = ("wav", "flac", "m4a")
ALLOWED_SOURCES = ("youtube", "itunes", "local")


def open_db(db_path: Path, init_schema: bool = False) -> sqlite3.Connection:
    if init_schema:
        db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=5.0)
    conn.execute("PRAGMA busy_timeout=5000;")
    if init_schema:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
    return conn


def cmd_init(db_path: Path) -> int:
    with closing(open_db(db_path, init_schema=True)):
        pass
    print(json.dumps({"ok": True}))
    return 0


def cmd_record(db_path: Path, fmt: str, source: str) -> int:
    if fmt not in ALLOWED_FORMATS:
        print(json.dumps({"error": "Invalid format"}), file=sys.stderr)
        return 1
    if source not in ALLOWED_SOURCES:
        print(json.dumps({"error": "Invalid source"}), file=sys.stderr)
        return 1
    init_needed = not db_path.exists()
    with closing(open_db(db_path, init_schema=init_needed)) as conn:
        try:
            conn.execute(
                """
                INSERT INTO download_stats (downloaded_on, format, source, count)
                VALUES (strftime('%Y-%m-%d', 'now'), ?, ?, 1)
                ON CONFLICT (downloaded_on, format, source)
                DO UPDATE SET count = count + 1
                """,
                (fmt, source),
            )
            conn.commit()
        except sqlite3.OperationalError:
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
            conn.execute(
                """
                INSERT INTO download_stats (downloaded_on, format, source, count)
                VALUES (strftime('%Y-%m-%d', 'now'), ?, ?, 1)
                ON CONFLICT (downloaded_on, format, source)
                DO UPDATE SET count = count + 1
                """,
                (fmt, source),
            )
            conn.commit()
    print(json.dumps({"ok": True}))
    return 0


def cmd_summary(db_path: Path) -> int:
    by_format = {fmt: 0 for fmt in ALLOWED_FORMATS}
    by_source = {src: 0 for src in ALLOWED_SOURCES}
    if not db_path.exists():
        print(json.dumps({"total": 0, "today": 0, "by_format": by_format, "by_source": by_source}))
        return 0
    uri = f"file:{db_path.resolve()}?mode=ro"
    with closing(sqlite3.connect(uri, uri=True, timeout=5.0)) as conn:
        conn.execute("PRAGMA busy_timeout=5000;")
        try:
            total = conn.execute("SELECT COALESCE(SUM(count), 0) FROM download_stats").fetchone()[0]
            today = conn.execute(
                "SELECT COALESCE(SUM(count), 0) FROM download_stats WHERE downloaded_on = strftime('%Y-%m-%d', 'now')"
            ).fetchone()[0]
            for row_fmt, count in conn.execute(
                "SELECT format, SUM(count) FROM download_stats GROUP BY format"
            ):
                if row_fmt in by_format:
                    by_format[row_fmt] = count
            for row_src, count in conn.execute(
                "SELECT source, SUM(count) FROM download_stats GROUP BY source"
            ):
                if row_src in by_source:
                    by_source[row_src] = count
        except sqlite3.OperationalError:
            total = 0
            today = 0
    print(
        json.dumps(
            {
                "total": total,
                "today": today,
                "by_format": by_format,
                "by_source": by_source,
            }
        )
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="mozaical anonymous download stats")
    parser.add_argument(
        "--db",
        default=os.environ.get("MOZAICAL_STATS_DB", str(DEFAULT_DB)),
        help="Path to SQLite database file",
    )
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("init")
    rec = sub.add_parser("record")
    rec.add_argument("--format", required=True, dest="fmt")
    rec.add_argument("--source", required=True)
    sub.add_parser("summary")

    args = parser.parse_args()
    db_path = Path(args.db)
    if args.command == "init":
        return cmd_init(db_path)
    if args.command == "record":
        return cmd_record(db_path, args.fmt.lower().strip(), args.source.lower().strip())
    return cmd_summary(db_path)


if __name__ == "__main__":
    raise SystemExit(main())
