"""Refresh the optional local city index with python3.11 tools/web/import-cities.py.

Or pass a downloaded DB-IP City Lite CSV.gz path as the only argument.
Source https://db-ip.com/db/download/ip-to-city-lite · CC BY 4.0.
Only the public address ranges, country codes and city names are retained.
Restart the server after a refresh. No downloads occur during startup or play.
"""
import csv
import gzip
import io
import os
import sqlite3
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from socket import AF_INET, AF_INET6, inet_pton
from urllib.request import Request, urlopen


def ranges(stream):
    for first, last, _, code, _, city, *_ in csv.reader(stream):
        if code == "ZZ":
            continue
        address = AF_INET6 if ":" in first else AF_INET
        start = inet_pton(address, first)
        end = inet_pton(address, last)
        if start > end or len(code) != 2 or not code.isalpha():
            raise ValueError("Invalid city file")
        yield len(start), start, end, code, city.strip() or None


def main():
    target = Path(os.getenv("KRL_CITY_DB") or Path(__file__).resolve().parents[2] / ".work/krl-cities.sqlite")
    target.parent.mkdir(parents=True, exist_ok=True)
    month = datetime.now(timezone.utc).strftime("%Y-%m")
    url = f"https://download.db-ip.com/free/dbip-city-lite-{month}.csv.gz"
    request = Request(url, headers={"User-Agent": "KRL local city database updater/1.0"})
    source = open(sys.argv[1], "rb") if len(sys.argv) > 1 else urlopen(request, timeout=90)
    # A partial download should never overwrite an existing index.
    with source, tempfile.TemporaryDirectory(dir=target.parent) as staging:
        temp = Path(staging) / "cities.sqlite"
        db = sqlite3.connect(temp)
        try:
            db.execute("PRAGMA journal_mode=OFF")
            db.execute("""CREATE TABLE ranges(
                size INTEGER, first BLOB, last BLOB, code TEXT, city TEXT,
                PRIMARY KEY(size,first)
            ) WITHOUT ROWID""")
            with gzip.GzipFile(fileobj=source) as zipped:
                stream = io.TextIOWrapper(zipped, encoding="utf-8-sig", newline="")
                db.executemany("INSERT INTO ranges VALUES(?,?,?,?,?)", ranges(stream))
            if not db.total_changes:
                raise ValueError("Empty city file")
            count = db.total_changes
            db.commit()
        finally:
            db.close()
        temp.replace(target)
        print(f"DB-IP City Lite · {count:,} ranges · {target}")


if __name__ == "__main__":
    main()
