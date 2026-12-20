#!/usr/bin/env python3
"""
Google Drive -> bulten.ccemboz.com statik site senkronizasyon ve indeksleme betiği.

Drive klasöründen şunları otomatik çeker:
  - YYYY-MM-DD.json            -> b/YYYY-MM-DD.json
  - motogp-seed.json           -> motogp-seed.json
  - wsbk-seed.json             -> wsbk-seed.json
  - YYYY-MM-DD-XX-*.webp       -> assets/archive/YYYY-MM-DD-XX-*.webp

Ve şunları otomatik yeniden üretir:
  - b/index.json
  - b/search-index.json
  - assets/archive/index.json
  - feed.xml
"""

from __future__ import annotations

import argparse
import hashlib
import html
import io
import json
import os
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "b"
ARCHIVE_IMG_DIR = ROOT / "assets" / "archive"
DATE_FILE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})\.json$")
IMG_FILE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})-(\d{2})(.*)\.webp$", re.IGNORECASE)
SEED_FILES = {"motogp-seed.json", "wsbk-seed.json"}
TAG_RE = re.compile(r"<[^>]+>")


def strip_html(text: str) -> str:
    cleaned = TAG_RE.sub(" ", text)
    cleaned = html.unescape(cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def download_drive_file(service, file_id: str) -> bytes:
    from googleapiclient.http import MediaIoBaseDownload
    request = service.files().get_media(fileId=file_id)
    buf = io.BytesIO()
    downloader = MediaIoBaseDownload(buf, request)
    done = False
    while not done:
        _, done = downloader.next_chunk()
    return buf.getvalue()


def sync_from_drive(folder_id: str, sa_json_str: str) -> List[str]:
    from google.oauth2 import service_account
    from googleapiclient.discovery import build

    creds_info = json.loads(sa_json_str)
    creds = service_account.Credentials.from_service_account_info(
        creds_info,
        scopes=["https://www.googleapis.com/auth/drive.readonly"],
    )
    service = build("drive", "v3", credentials=creds, cache_discovery=False)

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ARCHIVE_IMG_DIR.mkdir(parents=True, exist_ok=True)
    downloaded: List[str] = []
    page_token = None

    while True:
        resp = (
            service.files()
            .list(
                q=f"'{folder_id}' in parents and trashed = false",
                fields="nextPageToken, files(id, name, mimeType, md5Checksum, size, modifiedTime)",
                pageSize=100,
                pageToken=page_token,
            )
            .execute()
        )

        for item in resp.get("files", []):
            name = item.get("name", "")
            remote_md5 = item.get("md5Checksum")

            if DATE_FILE_RE.match(name):
                dest = DATA_DIR / name
                kind = "bulletin"
            elif name in SEED_FILES:
                dest = ROOT / name
                kind = "seed"
            elif IMG_FILE_RE.match(name):
                dest = ARCHIVE_IMG_DIR / name
                kind = "image"
            else:
                continue

            if dest.exists() and remote_md5:
                local_md5 = hashlib.md5(dest.read_bytes()).hexdigest()
                if local_md5 == remote_md5:
                    continue

            raw = download_drive_file(service, item["id"])

            if kind == "bulletin":
                parsed = json.loads(raw.decode("utf-8"))
                if "panes" not in parsed or not isinstance(parsed["panes"], dict):
                    print(f"[ATLANDI] Geçersiz bülten şeması: {name}")
                    continue
            elif kind == "seed":
                parsed = json.loads(raw.decode("utf-8"))
                if "calendar" not in parsed:
                    print(f"[ATLANDI] Geçersiz seed şeması: {name}")
                    continue

            dest.write_bytes(raw)
            downloaded.append(name)
            print(f"[İNDİRİLDİ:{kind}] {name} ({len(raw)} bayt, sha256={sha256_bytes(raw)[:12]})")

        page_token = resp.get("nextPageToken")
        if not page_token:
            break

    return downloaded


def extract_articles(date_str: str, pane_html: str) -> List[Dict[str, str]]:
    articles: List[Dict[str, str]] = []
    section_pattern = re.compile(r"<section[^>]*>(.*?)</section>", re.DOTALL | re.IGNORECASE)
    h2_pattern = re.compile(r"<h2>(.*?)</h2>", re.DOTALL | re.IGNORECASE)
    article_pattern = re.compile(r"<article[^>]*>(.*?)</article>", re.DOTALL | re.IGNORECASE)
    brand_pattern = re.compile(r'<span class="bname">(.*?)</span>', re.DOTALL | re.IGNORECASE)
    h3_pattern = re.compile(r"<h3>(.*?)</h3>", re.DOTALL | re.IGNORECASE)
    p_pattern = re.compile(r"<p>(.*?)</p>", re.DOTALL | re.IGNORECASE)

    for sec_match in section_pattern.finditer(pane_html):
        sec_html = sec_match.group(1)
        h2_m = h2_pattern.search(sec_html)
        category = strip_html(h2_m.group(1)) if h2_m else ""
        for art_match in article_pattern.finditer(sec_html):
            art_html = art_match.group(1)
            brand_m = brand_pattern.search(art_html)
            h3_m = h3_pattern.search(art_html)
            p_m = p_pattern.search(art_html)
            title = strip_html(h3_m.group(1)) if h3_m else ""
            if not title:
                continue
            excerpt = strip_html(p_m.group(1)) if p_m else ""
            if len(excerpt) > 220:
                excerpt = excerpt[:217].rstrip() + "…"
            articles.append(
                {
                    "date": date_str,
                    "category": category,
                    "brand": strip_html(brand_m.group(1)) if brand_m else "",
                    "title": title,
                    "excerpt": excerpt,
                }
            )
    return articles


def img_rank(suffix: str) -> int:
    if suffix == "-editorial-v2":
        return 100
    if suffix == "-editorial-v1":
        return 95
    if suffix.startswith("-editorial"):
        return 90
    if suffix == "":
        return 80
    if suffix.startswith("-photo"):
        return 50
    if suffix.startswith("-cutout"):
        return 40
    return 10



NAMED_DAY_IMAGES = {
    "2026-10-16": {
        "0": "2026-10-16-bmw-editorial-v2.webp",
        "1": "2026-10-16-ducati-editorial-v2.webp",
        "2": "2026-10-16-yamaha-editorial-v2.webp",
        "3": "2026-10-16-cfmoto-editorial-v2.webp",
        "4": "2026-10-16-dainese-editorial-v2.webp",
        "5": "2026-10-16-sidi-editorial-v2.webp",
        "6": "2026-10-16-roof-editorial-v2.webp",
        "7": "2026-10-16-honda-editorial-v2.webp",
        "8": "2026-10-16-turkiye-editorial-v2.webp",
    },
    "2026-10-17": {
        "0": "2026-10-17-hero-editorial-v2.webp",
        "1": "2026-10-17-royal-editorial-v2.webp",
    },
    "2026-10-18": {
        "0": "2026-10-18-honda-editorial-v2.webp",
        "1": "2026-10-18-kawasaki-editorial-v2.webp",
        "2": "2026-10-18-race-editorial-v2.webp",
    },
    "2026-10-19": {
        "0": "2026-10-19-rebel-editorial-v2.webp",
        "1": "2026-10-19-race-editorial-v2.webp",
    },
    "2026-10-20": {
        "0": "2026-10-20-kle-editorial-v2.webp",
        "1": "2026-10-20-cfmoto-editorial-v1.webp",
        "2": "2026-10-20-enfield-editorial-v1.webp",
        "4": "2026-10-20-alpinestars-editorial-v1.webp",
        "5": "2026-10-20-shark-editorial-v2.webp",
        "6": "2026-10-20-honda-editorial-v1.webp",
        "9": "2026-10-20-acem-editorial-v1.webp",
        "10": "2026-10-20-racing-editorial-v1.webp",
    },
}


def rebuild_archive_image_index() -> None:
    if not ARCHIVE_IMG_DIR.exists():
        return
    by_day_idx: Dict[str, Dict[int, tuple]] = defaultdict(dict)
    for p in sorted(ARCHIVE_IMG_DIR.glob("*.webp")):
        m = IMG_FILE_RE.match(p.name)
        if not m:
            continue
        day, idx_str, suffix = m.group(1), m.group(2), m.group(3)
        idx = int(idx_str)
        prev = by_day_idx[day].get(idx)
        if prev is None or img_rank(suffix) > prev[0]:
            by_day_idx[day][idx] = (img_rank(suffix), p.name)

    index = {}
    for day in sorted(by_day_idx):
        keys = sorted(by_day_idx[day])
        # Eğer günde 00 dosyası varsa 0-tabanlı, yoksa 1-tabanlı (01 = 1. haber = index 0)
        offset = 0 if 0 in by_day_idx[day] else 1
        mapping = {}
        for k in keys:
            art_idx = k - offset
            if art_idx >= 0:
                mapping[str(art_idx)] = by_day_idx[day][k][1]
        index[day] = mapping
    for day, named_map in NAMED_DAY_IMAGES.items():
        valid_map = {k: v for k, v in named_map.items() if (ARCHIVE_IMG_DIR / v).exists()}
        if valid_map:
            index[day] = valid_map

    # Haber sayısı dışına taşan eski/fazla görselleri (ör. 2026-10-15) filtrele
    for day in list(index.keys()):
        b_file = DATA_DIR / f"{day}.json"
        if b_file.exists():
            tr_html = json.loads(b_file.read_text(encoding="utf-8")).get("panes", {}).get("tr", "")
            n_arts = len(re.findall(r"<article\b", tr_html, re.IGNORECASE))
            index[day] = {k: v for k, v in index[day].items() if int(k) < n_arts}

    index = dict(sorted(index.items()))

    (ARCHIVE_IMG_DIR / "index.json").write_text(
        json.dumps(index, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"[GÖRSEL] {len(index)} gün, {sum(len(v) for v in index.values())} görsel indekslendi.")


def rebuild_indexes() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    days = sorted(m.group(1) for path in DATA_DIR.iterdir() if (m := DATE_FILE_RE.match(path.name)))
    latest = days[-1] if days else None
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    (DATA_DIR / "index.json").write_text(
        json.dumps({"days": days, "latest": latest, "count": len(days), "updated_at": now_iso}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    search_entries: List[Dict[str, str]] = []
    recent_days = list(reversed(days[-14:]))
    rss_items: List[Dict[str, str]] = []

    for day in reversed(days):
        raw = (DATA_DIR / f"{day}.json").read_text(encoding="utf-8")
        data = json.loads(raw)
        tr_html = data.get("panes", {}).get("tr", "")
        day_articles = extract_articles(day, tr_html)
        search_entries.extend(day_articles)

        if day in recent_days:
            ozet_m = re.search(r'<p class="ozet">(.*?)</p>', tr_html, re.DOTALL | re.IGNORECASE)
            ozet = strip_html(ozet_m.group(1)) if ozet_m else ""
            rss_items.append(
                {
                    "date": day,
                    "title": f"Motosiklet Bülteni — {day}",
                    "description": ozet or f"{len(day_articles)} haber",
                    "link": f"https://bulten.ccemboz.com/?date={day}",
                }
            )

    (DATA_DIR / "search-index.json").write_text(
        json.dumps({"updated_at": now_iso, "items": search_entries}, ensure_ascii=False),
        encoding="utf-8",
    )

    write_rss(rss_items)
    rebuild_archive_image_index()
    print(f"[TAMAM] {len(days)} sayı, {len(search_entries)} aranabilir haber indekslendi. Güncel sayı: {latest}")


def write_rss(items: List[Dict[str, str]]) -> None:
    rss = ET.Element("rss", {"version": "2.0"})
    channel = ET.SubElement(rss, "channel")
    ET.SubElement(channel, "title").text = "Motosiklet Bülteni — ccemboz.com"
    ET.SubElement(channel, "link").text = "https://bulten.ccemboz.com/"
    ET.SubElement(channel, "description").text = "Günlük motosiklet sektörü haber bülteni (TR / EN / JP)"
    ET.SubElement(channel, "language").text = "tr"

    for item in items:
        el = ET.SubElement(channel, "item")
        ET.SubElement(el, "title").text = item["title"]
        ET.SubElement(el, "link").text = item["link"]
        ET.SubElement(el, "guid", {"isPermaLink": "true"}).text = item["link"]
        ET.SubElement(el, "description").text = item["description"]
        dt = datetime.strptime(item["date"], "%Y-%m-%d").replace(tzinfo=timezone.utc)
        ET.SubElement(el, "pubDate").text = dt.strftime("%a, %d %b %Y 01:00:00 +0300")

    tree = ET.ElementTree(rss)
    ET.indent(tree, space="  ")
    tree.write(ROOT / "feed.xml", encoding="utf-8", xml_declaration=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sync", action="store_true")
    parser.add_argument("--local-rebuild", action="store_true")
    args = parser.parse_args()

    if args.sync:
        folder_id = os.environ.get("GDRIVE_FOLDER_ID", "").strip()
        sa_json = os.environ.get("GDRIVE_SERVICE_ACCOUNT_JSON", "").strip()
        if not folder_id or not sa_json:
            raise SystemExit("Hata: GDRIVE_FOLDER_ID ve GDRIVE_SERVICE_ACCOUNT_JSON ortam değişkenleri gerekli.")
        sync_from_drive(folder_id, sa_json)

    rebuild_indexes()


if __name__ == "__main__":
    main()
