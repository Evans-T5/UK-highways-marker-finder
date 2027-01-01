#!/usr/bin/env python3
"""Fetch approved public RSS roadworks feeds into a safe, static JSON snapshot.

Feed text is treated as untrusted plain text. No HTML is rendered and no
coordinates are inferred. A failed feed is marked unavailable, never clear.
"""
import hashlib
import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

SOURCES = [
    {
        "id": "wales-trunk-roadworks-en",
        "name": "Traffic Wales — motorway and trunk road works (English)",
        "nation": "Wales",
        "coverage": "Motorway and trunk road network only",
        "url": "https://traffic.wales/feeds/roadworks/rss.xml",
        "attribution": "Traffic Wales",
    },
    {
        "id": "ni-trunk-roadworks",
        "name": "TrafficWatchNI — trunk roads and motorways",
        "nation": "Northern Ireland",
        "coverage": "Trunk roads and motorways across Northern Ireland",
        "url": "https://rss.trafficwatchni.com/trafficwatchni_roadworks_rss.xml",
        "attribution": "DfI Traffic Information and Control Centre",
    },
    {
        "id": "ni-greater-belfast-roadworks",
        "name": "TrafficWatchNI — Greater Belfast road works",
        "nation": "Northern Ireland",
        "coverage": "All roads in the Greater Belfast area",
        "url": "https://rss.trafficwatchni.com/trafficwatchni_roadworks_belfast_rss.xml",
        "attribution": "DfI Traffic Information and Control Centre",
    },
]

MAX_BYTES = 5 * 1024 * 1024
USER_AGENT = "UK-Traffic-Manager-Roadworks-Importer/1.0"


class TextOnly(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def plain_text(value):
    if not value:
        return ""
    parser = TextOnly()
    try:
        parser.feed(value)
        parser.close()
        value = " ".join(parser.parts)
    except Exception:
        value = re.sub(r"<[^>]*>", " ", value)
    return re.sub(r"\\s+", " ", html.unescape(value)).strip()


def child_text(element, names):
    for child in list(element):
        local = child.tag.rsplit("}", 1)[-1].lower()
        if local in names:
            if local == "link":
                href = child.attrib.get("href")
                if href:
                    return href.strip()
            return "".join(child.itertext()).strip()
    return ""


def parse_feed(payload, source):
    root = ET.fromstring(payload)
    entries = [e for e in root.iter() if e.tag.rsplit("}", 1)[-1].lower() in ("item", "entry")]
    records = []
    for entry in entries:
        title = plain_text(child_text(entry, {"title"}))
        description = plain_text(child_text(entry, {"description", "summary", "content", "encoded"}))
        link = child_text(entry, {"link"})
        guid = child_text(entry, {"guid", "id"}) or link or title
        published = child_text(entry, {"pubdate", "published", "updated", "date"})
        if not title and not description:
            continue
        identity = hashlib.sha256((source["id"] + "|" + guid).encode("utf-8")).hexdigest()[:20]
        records.append({
            "id": identity,
            "sourceId": source["id"],
            "sourceName": source["name"],
            "nation": source["nation"],
            "title": title or "Roadworks update",
            "description": description,
            "link": link if link.startswith(("https://", "http://")) else source["url"],
            "published": published,
            "coverage": source["coverage"],
            "attribution": source["attribution"],
            "location": None,
            "coordinates": None,
        })
    return records


def fetch(source):
    request = urllib.request.Request(source["url"], headers={"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml"})
    with urllib.request.urlopen(request, timeout=25) as response:
        payload = response.read(MAX_BYTES + 1)
    if len(payload) > MAX_BYTES:
        raise ValueError("Feed exceeded the 5 MB safety limit")
    return parse_feed(payload, source)


def classify_overall_status(statuses):
    available_count = sum(source["status"] == "available" for source in statuses)
    if available_count == 0:
        return "unavailable"
    if available_count < len(statuses):
        return "partial"
    return "available"


def build_snapshot():
    generated = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    statuses = []
    records = []
    for source in SOURCES:
        checked = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
        try:
            items = fetch(source)
            records.extend(items)
            statuses.append({
                "id": source["id"], "name": source["name"], "nation": source["nation"],
                "coverage": source["coverage"], "url": source["url"],
                "attribution": source["attribution"], "status": "available",
                "checkedAt": checked, "recordCount": len(items), "error": None,
            })
        except Exception as exc:
            print(f"WARNING: {source['id']}: {type(exc).__name__}: {exc}", file=sys.stderr)
            statuses.append({
                "id": source["id"], "name": source["name"], "nation": source["nation"],
                "coverage": source["coverage"], "url": source["url"],
                "attribution": source["attribution"], "status": "unavailable",
                "checkedAt": checked, "recordCount": 0,
                "error": f"Feed unavailable ({type(exc).__name__})",
            })
    return {
        "schemaVersion": 1,
        "generatedAt": generated,
        "overallStatus": classify_overall_status(statuses),
        "notice": "These feeds have limited geographic coverage. Missing or unavailable data does not mean a road is clear.",
        "sources": statuses,
        "records": records,
    }


if __name__ == "__main__":
    output = Path(sys.argv[1] if len(sys.argv) > 1 else "test/data/roadworks-snapshot.json")
    output.parent.mkdir(parents=True, exist_ok=True)
    snapshot = build_snapshot()
    output.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\\n", encoding="utf-8")
    print(f"Wrote {len(snapshot['records'])} records; {sum(s['status'] == 'available' for s in snapshot['sources'])}/{len(snapshot['sources'])} feeds available")
