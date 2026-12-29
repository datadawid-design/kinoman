"""Stage 3b: directors' birth/death dates from Wikidata (for 'urodziny dnia').
IMDb title.crew gives the exact director IDs of every portal title."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from jw import ROOT  # noqa: E402
from wikidata import people  # noqa: E402

if __name__ == "__main__":
    nodes = json.load(open(os.path.join(ROOT, "cache", "nodes.json"), encoding="utf-8"))
    slim = os.path.join(ROOT, "cache", "imdb", "slim.json")
    if not os.path.exists(slim):
        print("no IMDb slim file, keeping previous people.json")
        sys.exit(0)
    crew = json.load(open(slim))["crew"]
    films_of = {}
    for nid, n in nodes.items():
        tt = n["content"]["externalIds"].get("imdbId")
        for d in crew.get(tt, []):
            films_of.setdefault(d, []).append(nid)
    ppl = people(list(films_of))
    names = {}
    for n in nodes.values():
        for c in n["content"].get("credits") or []:
            if c["role"] == "DIRECTOR":
                names.setdefault(n["id"], []).append(c["name"])
    for nm, p in ppl.items():
        p["films"] = films_of.get(nm, [])
        cands = [x for f in p["films"] for x in names.get(f, [])]
        p["name"] = max(set(cands), key=cands.count) if cands else p.get("pl")
    json.dump(ppl, open(os.path.join(ROOT, "cache", "people.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print("people", len(ppl))
