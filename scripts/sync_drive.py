#!/usr/bin/env python3
"""
Google Drive -> bulten.ccemboz.com statik site senkronizasyon ve indeksleme betiği.

Kullanım:
  python scripts/sync_drive.py --sync           # Drive'dan yeni YYYY-MM-DD.json dosyalarını indirir + indeks/RSS üretir
  python scripts/sync_drive.py --local-rebuild  # Yalnızca mevcut b/ klasöründeki JSON'lardan indeks/RSS üretir
"""

from __future__ import annotations

import argparse
import hashlib
import html
import io
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "b"
DATE_FILE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})\.json$")
TAG_RE = re.compile(r"<[^>]+>")


def strip_html(text: str) -> str:
    cleaned = TAG_RE.sub(" ", text)
    cleaned = html.unescape(cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sync_from_drive(folder_id: str, sa_json_str: str) -> List[str]:
    from google.oauth2 import service_account
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaIoBaseDownload

    creds_info = json.loads(sa_json_str)
    creds = service_account.Credentials.from_service_account_info(
        creds_info,
        scopes=["https://www.googleapis.com/auth/drive.readonly"],
    )
    service = build("drive", "v3", credentials=creds, cache_discovery=False)

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    downloaded: List[str] = []
    page_token = None

    while True:
        resp = (
            service.files()
            .list(
                q=f"'{folder_id}' in parents and mimeType = 'application/json' and trashed = false",
                fields="nextPageToken, files(id, name, md5Checksum, size, modifiedTime)",
                pageSize=100,
                pageToken=page_token,
            )
            .execute()
        )

        for item in resp.get("files", []):
            name = item.get("name", "")
            if not DATE_FILE_RE.match(name):
                continue

            dest = DATA_DIR / name
            # Dosya zaten aynı MD5 ile yerelde varsa tekrar indirme
            remote_md5 = item.get("md5Checksum")
            if dest.exists() and remote_md5:
                local_md5 = hashlib.md5(dest.read_bytes()).hexdigest()
                if local_md5 == remote_md5:
                    continue

            request = service.files().get_media(fileId=item["id"])
            buf = io.BytesIO()
            downloader = MediaIoBaseDownload(buf, request)
            done = False
            while not done:
                _, done = downloader.next_chunk()

            raw = buf.getvalue()
            # JSON geçerliliğini doğrula
            parsed = json.loads(raw.decode("utf-8"))
            if "panes" not in parsed or not isinstance(parsed["panes"], dict):
                print(f"[ATLANDI] Geçersiz şema: {name}")
                continue

            dest.write_bytes(raw)
            downloaded.append(name)
            print(f"[İNDİRİLDİ] {name} ({len(raw)} bayt, sha256={sha256_bytes(raw)[:12]})")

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


def rebuild_indexes() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    days: List[str] = []
    for path in sorted(DATA_DIR.iterdir()):
        m = DATE_FILE_RE.match(path.name)
        if m:
            days.append(m.group(1))

    days.sort()
    latest = days[-1] if days else None
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    index_payload = {
        "days": days,
        "latest": latest,
        "count": len(days),
        "updated_at": now_iso,
    }
    (DATA_DIR / "index.json").write_text(
        json.dumps(index_payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    search_entries: List[Dict[str, str]] = []
    # Son 14 sayıyı RSS'e koymak için hazırla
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
    parser.add_argument("--sync", action="store_true", help="Google Drive API üzerinden yeni JSON dosyalarını çek")
    parser.add_argument("--local-rebuild", action="store_true", help="Yalnızca yerel b/ klasöründen indeks ve RSS üret")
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
