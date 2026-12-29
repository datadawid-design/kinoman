"""Stage 5: merge recommendation signals, resolve to JustWatch, pick top 2xN."""
import json
import math
import os
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(__file__))
import jw  # noqa: E402

ROOT = jw.ROOT
MAX_PER_DIRECTOR = 4


def jw_by_imdb(title, year, imdb_id):
    q = """query($q:String!){ popularTitles(country:PL, first:8, filter:{searchQuery:$q}) {
      edges { node { id content(country:PL, language:"pl") { externalIds { imdbId } } } } } }"""
    for t in (title, f"{title} {year}"):
        d = jw._post(q, {"q": t})
        for e in d["data"]["popularTitles"]["edges"]:
            if e["node"]["content"]["externalIds"].get("imdbId") == imdb_id:
                return e["node"]["id"]
    return None


def main():
    cands = json.load(open(os.path.join(ROOT, "cache", "rec_candidates.json"), encoding="utf-8"))
    imdb = json.load(open(os.path.join(ROOT, "cache", "imdb", "slim.json")))
    rat, crew, basics = imdb["rat"], imdb["crew"], imdb["basics"]
    res = json.load(open(os.path.join(ROOT, "data", "resolved.json"), encoding="utf-8"))
    own = {r["id"] for r in res["watchlist"] + res["watched"] if r["id"]}
    nodes = json.load(open(os.path.join(ROOT, "cache", "nodes.json"), encoding="utf-8"))
    own_imdb = {nodes[i]["content"]["externalIds"].get("imdbId") for i in own if i in nodes}

    merged = {}
    jw_c = sorted([c for c in cands if c["jw"]], key=lambda c: -c["score"])
    print("jw candidates", len(jw_c))
    for c in jw_c:
        if c["score"] < 2 and len(merged) > 900:
            break
        try:
            n = jw.by_id(c["jw"])
        except RuntimeError:
            n = None
        if not n:
            continue
        tt = n["content"]["externalIds"].get("imdbId")
        key = tt or c["key"]
        if tt in own_imdb:
            continue
        m = merged.setdefault(key, {"imdb": tt, "jw": c["jw"], "score": 0.0, "dir": [], "sim": [], "dir_ids": []})
        m["jw"] = c["jw"]
        m["score"] += c["score"]
        m["sim"] = sorted(set(m["sim"]) | set(c["sim"]))
    for c in cands:
        if c["jw"]:
            continue
        m = merged.setdefault(c["imdb"], {"imdb": c["imdb"], "jw": None, "score": 0.0, "dir": [], "sim": [], "dir_ids": []})
        m["score"] += c["score"]
        m["dir"] = sorted(set(m["dir"]) | set(c["dir"]))
        m["dir_ids"] = sorted(set(m["dir_ids"]) | set(c["dir_ids"]))
    for m in merged.values():
        tt = m["imdb"]
        if tt and tt in rat:
            r, v = rat[tt]
            m["imdb_rating"], m["imdb_votes"] = r, v
            m["final"] = m["score"] + (r - 7.0) * 0.8 + math.log10(v) * 0.3
            if not m["dir_ids"]:
                m["dir_ids"] = crew.get(tt, [])
        else:
            m["final"] = m["score"] - 2  # no verifiable quality signal -> penalised
        m["multi"] = bool(m["dir"]) + bool(m["sim"])
    ranked = sorted(merged.values(), key=lambda m: -m["final"])
    target = 2 * len(res["watchlist"])
    per_dir = defaultdict(int)
    picked = []
    for m in ranked:
        if len(picked) >= target:
            break
        if m.get("imdb_rating") is not None and m["imdb_rating"] < 6.8:
            continue
        if any(per_dir[d] >= MAX_PER_DIRECTOR for d in m["dir_ids"]):
            continue
        if not m["jw"]:
            b = basics.get(m["imdb"])
            if not b:
                continue
            try:
                m["jw"] = jw_by_imdb(b["title"], b["year"], m["imdb"]) or jw_by_imdb(b["orig"], b["year"], m["imdb"])
            except RuntimeError:
                m["jw"] = None
            if not m["jw"]:
                continue
        if m["jw"] in own:
            continue
        for d in m["dir_ids"]:
            per_dir[d] += 1
        picked.append(m)
    json.dump(picked, open(os.path.join(ROOT, "data", "recs.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump([m["jw"] for m in picked], open(os.path.join(ROOT, "data", "recs_ids.json"), "w"))
    print("picked", len(picked), "both-signals", sum(1 for m in picked if m["multi"] == 2))


if __name__ == "__main__":
    main()
