"""Freeze one Polish discovery pool per calendar month, independently of ratings."""
import datetime as dt
import json
from pathlib import Path
from zoneinfo import ZoneInfo

import jw
from build import film_record

OUT = Path(jw.ROOT) / "data" / "monthly.js"
PREFIX = "window.KINOMAN_MONTHLY="


def discover(day):
    # More than one chart so a blockbuster week doesn't drown out smaller films.
    pools = [(100, ""), (45, "doc"), (45, "crm"), (45, "scf"), (45, "drm"), (45, "cmy")]
    first = (day - dt.timedelta(days=365)).isoformat()
    recent = (day - dt.timedelta(days=90)).isoformat()
    today = day.isoformat()
    films = {}
    for size, genre in pools:
        genre_filter = ', genres:["' + genre + '"]' if genre else ""
        query = """{ popularTitles(country:PL, first:%d, filter:{
          objectTypes:[MOVIE], releaseYear:{min:%d, max:%d} %s
        }) { edges { node { %s } } } }""" % (size, day.year - 1, day.year, genre_filter, jw.NODE)
        try:
            edges = jw._post(query, ttl=3600)["data"]["popularTitles"]["edges"]
        except (KeyError, TypeError, RuntimeError) as err:
            print("Chart unavailable:", genre or "all", err)
            continue
        for rank, edge in enumerate(edges, 1):
            try:
                f = film_record(edge["node"], {}, None)
            except (KeyError, TypeError, AttributeError):
                continue
            if f["type"] != "MOVIE" or not all(f.get(k) for k in ("id", "t", "p", "g", "jw", "date")):
                continue
            if f["id"] in films or not first <= f["date"] <= today or (f.get("rt") or 0) < 60:
                continue
            offers = [o for o in f.get("of", []) if (o.get("from") or "") <= today <= (o.get("to") or "9999")]
            if not offers:
                continue
            f["of"] = offers
            f["chart"] = rank if not genre else rank + 30
            dates = [o["from"] for o in offers if o["k"] in ("sub", "free") and o.get("from", "") >= recent]
            f["news"] = max([f["date"], *dates])
            f["bd"] = f.get("bd", [])[:3]
            films[f["id"]] = f
    return list(films.values())


def main():
    day = dt.datetime.now(ZoneInfo("Europe/Warsaw")).date()
    month = day.strftime("%Y-%m")
    if OUT.exists():
        old = json.loads(OUT.read_text(encoding="utf-8").removeprefix(PREFIX).rstrip(";\n"))
        if old["month"] >= month and len(old["films"]) >= 10:
            print("Already published:", old["month"])
            return
    films = discover(day)
    if len(films) < 40:
        raise RuntimeError("Incomplete discovery pool; preserve previous edition and retry next run")
    payload = {"month": month, "asOf": day.isoformat(), "films": films}
    tmp = OUT.with_suffix(".tmp")
    tmp.write_text(PREFIX + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    tmp.replace(OUT)
    print("Published pool:", month, len(films))


if __name__ == "__main__":
    main()
