# -*- coding: utf-8 -*-
"""
openmovie — بهینه‌سازی پوسترها برای نسخهٔ استاتیک (GitHub Pages)

پوسترهای کش‌شده در server/data/posters/ (فایل‌های TMDB) را به WebP سبک
در data/media/posters/<shard>/ تبدیل می‌کند تا در سایت استاتیک استفاده شوند.

اجرا (از پوشهٔ server):
    python scripts/export-posters.py
"""
import json
import os
import sqlite3
import sys
from concurrent.futures import ProcessPoolExecutor

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC_DIR = os.path.join(ROOT, "server", "data", "posters")
DB_PATH = os.path.join(ROOT, "server", "data", "openmovie.db")
OUT_DIR = os.path.join(ROOT, "data", "media", "posters")

WIDTH = 200
QUALITY = 65
METHOD = 6


def shard_of(name):
    return name[:2].lower()


def convert(args):
    src, dst = args
    try:
        im = Image.open(src)
        if im.mode != "RGB":
            im = im.convert("RGB")
        if im.width > WIDTH:
            h = max(1, round(im.height * WIDTH / im.width))
            im = im.resize((WIDTH, h), Image.LANCZOS)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst, "WEBP", quality=QUALITY, method=METHOD)
        return os.path.getsize(dst)
    except Exception as exc:  # noqa: BLE001
        return "ERR:" + str(exc)


def main():
    if not os.path.isdir(SRC_DIR):
        print("پوشهٔ پوستر پیدا نشد:", SRC_DIR)
        sys.exit(1)

    con = sqlite3.connect("file:" + DB_PATH.replace("\\", "/") + "?mode=ro", uri=True)
    names = set()
    for (payload,) in con.execute("SELECT payload FROM titles"):
        if not payload:
            continue
        try:
            data = json.loads(payload)
        except Exception:
            continue
        poster = str(data.get("poster") or "")
        if poster.startswith("/api/poster/"):
            name = poster[len("/api/poster/"):]
            if name:
                names.add(os.path.basename(name))
    con.close()

    jobs = []
    missing = 0
    for name in sorted(names):
        base = os.path.splitext(name)[0]
        src = os.path.join(SRC_DIR, name)
        if not os.path.isfile(src):
            # شاید پسوند متفاوت باشد
            alt = None
            for ext in (".jpg", ".jpeg", ".png", ".webp"):
                cand = os.path.join(SRC_DIR, base + ext)
                if os.path.isfile(cand):
                    alt = cand
                    break
            if not alt:
                missing += 1
                continue
            src = alt
        dst = os.path.join(OUT_DIR, shard_of(base), base + ".webp")
        jobs.append((src, dst))

    print("posters referenced:", len(names), "jobs:", len(jobs), "missing:", missing)

    os.makedirs(OUT_DIR, exist_ok=True)
    total = 0
    errors = 0
    done = 0
    with ProcessPoolExecutor(max_workers=4) as pool:
        for result in pool.map(convert, jobs, chunksize=64):
            done += 1
            if isinstance(result, int):
                total += result
            else:
                errors += 1
                if errors <= 5:
                    print("  !", result)
            if done % 1000 == 0:
                print("  progress:", done, "/", len(jobs), "bytes:", total)

    print("done. converted:", done - errors, "errors:", errors, "total MB:", round(total / 1048576, 1))
    print("output:", OUT_DIR)


if __name__ == "__main__":
    main()
