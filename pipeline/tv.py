"""Stage 6: Polish TV schedule (teleman.pl station pages, ~13-14 days ahead).

A broadcast is matched to a portal title only when the normalised Polish or
original title is identical AND the production year printed by Teleman is
within +-1 year. No fuzzy guessing.
"""
import datetime as dt
import html
import json
import os
import re
import sys
import time

import requests

sys.path.insert(0, os.path.dirname(__file__))
from jw import norm, ROOT  # noqa: E402

CHANNELS = """13-Ulica Ale-Kino AMC AXN AXN-Black AXN-White BBC-Brit BBC-First CanalPlus-1 CanalPlus-360
CanalPlus-Dokument CanalPlus-Film CanalPlus CanalPlus-Seriale Cinemax Cinemax2 Comedy-Central Epic-Drama Film-Cafe
Filmbox-Action Filmbox-Family Filmbox-Extra-HD FilmBox-Arthouse Filmbox-Premium FilmMania FOX FOX-Comedy HBO HBO2 HBO3
Kino-Polska Paramount-Network Planete Polsat Polsat-2 Polsat-Cafe Polsat-Doku Polsat-Film Polsat-Film-2 Polsat-Play
Puls Puls-2 SCI-FI Stopklatka-TV Super-Polsat TV4 TV6 TVN TVN-Siedem TVN-Fabula TVP-1 TVP-2 tvp-dokument TVP-HD
TVP-Kultura tvp-kultura-2 TVP-Rozrywka TVP-Seriale Warner-TV WP Metro-TV Zoom-TV TTV Nowa-TV Tele-5 Romance-TV
Polonia-1 DTX TVP-Historia Canal-Plus-Extra-1""".split()
UA = {"User-Agent": "Mozilla/5.0 (Kinoman personal TV planner)"}
LI = re.compile(r'<li id="prog(\d+)" class="cat-(\w+)[^"]*">(.*?)</li>', re.S)
CH_NAME = re.compile(r'<h1[^>]*>(.*?)</h1>', re.S)


def parse_day(slug, day):
    url = f"https://www.teleman.pl/program-tv/stacje/{slug}?date={day.isoformat()}"
    r = requests.get(url, headers=UA, timeout=30)
    if r.status_code != 200:
        return None, []
    h = r.text
    name = slug
    m = re.search(r'<title>(.*?) - Program TV', h, re.I)
    if m:
        name = html.unescape(m.group(1)).strip()
    items, prev_min, cur = [], -1, day
    for pid, cat, body in LI.findall(h):
        t = re.search(r"<em>(\d{1,2}):(\d{2})</em>", body)
        a = re.search(r'<div class="detail"><a href="(/tv/[^"]+)">(.*?)</a>', body, re.S)
        if not t or not a:
            continue
        mins = int(t.group(1)) * 60 + int(t.group(2))
        if mins < prev_min:
            cur = day + dt.timedelta(days=1)
        prev_min = mins
        g = re.search(r'<p class="genre">(.*?)</p>', body, re.S)
        genre = html.unescape(re.sub("<[^>]+>", "", g.group(1))) if g else ""
        y = re.findall(r"(19\d\d|20\d\d)", genre)
        items.append({"pid": pid, "cat": cat, "date": cur.isoformat(), "time": f"{int(t.group(1)):02d}:{t.group(2)}",
                      "title": html.unescape(re.sub("<[^>]+>", "", a.group(2))).strip(), "href": a.group(1),
                      "genre": genre, "year": int(y[-1]) if y else None,
                      "url": f"https://www.teleman.pl/program-tv/stacje/{slug}?date={day.isoformat()}#prog{pid}"})
    return name, items


def collect(days=15, delay=0.2, workers=4):
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(workers) as ex:
        parts = list(ex.map(lambda s: collect_channel(s, days, delay), CHANNELS))
    return [it for p in parts for it in p]


def collect_channel(slug, days, delay):
    today = dt.date.today()
    allitems = []
    if True:
        name = slug
        for i in range(days):
            day = today + dt.timedelta(days=i)
            try:
                n, items = parse_day(slug, day)
            except requests.RequestException:
                items, n = [], None
            time.sleep(delay)
            if n is None or not items:
                if i > 0:
                    break
                continue
            name = n
            for it in items:
                it["channel"] = name
                it["slug"] = slug
            allitems += items
        print(slug, name, len(allitems), flush=True)
    return allitems


def match(items, films):
    idx = {}
    for f in films:
        for t in {f.get("title"), f.get("original")}:
            if t:
                idx.setdefault(norm(t), []).append(f)
    out = []
    for it in items:
        for f in idx.get(norm(it["title"]), []):
            if it["year"] and f.get("year") and abs(it["year"] - f["year"]) <= 1:
                out.append({**{k: it[k] for k in ("date", "time", "channel", "url", "title", "genre", "cat")},
                            "id": f["id"]})
    out.sort(key=lambda x: (x["date"], x["time"]))
    return out


NAV = re.compile(r'<a href="/program-tv/stacje/([^"?#]+)"[^>]*>([^<]+)</a>')


def fix_names(items):
    """Channel display names from Teleman's own station index."""
    try:
        h = requests.get("https://www.teleman.pl/program-tv", headers=UA, timeout=30).text
        names = {slug: html.unescape(n).strip() for slug, n in NAV.findall(h)}
    except requests.RequestException:
        names = {}
    for it in items:
        if it.get("channel") == it.get("slug") and it["slug"] in names:
            it["channel"] = names[it["slug"]]
    return items


if __name__ == "__main__":
    films = json.load(open(os.path.join(ROOT, "data", "tv_index.json"), encoding="utf-8"))
    raw = os.path.join(ROOT, "cache", "tv_raw.json")
    if "--rematch" in sys.argv and os.path.exists(raw):
        items = json.load(open(raw, encoding="utf-8"))
    else:
        items = collect()
    items = fix_names(items)
    json.dump(items, open(raw, "w", encoding="utf-8"), ensure_ascii=False)
    m = match(items, films)
    meta = {"generated": dt.datetime.now(dt.timezone.utc).isoformat(), "channels": len(CHANNELS),
            "broadcasts_scanned": len(items),
            "window_to": max((i["date"] for i in items), default=None), "airings": m}
    json.dump(meta, open(os.path.join(ROOT, "data", "tv.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("matched", len(m), "of", len(items))
