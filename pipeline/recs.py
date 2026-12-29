"""Stage 4: transparent recommendation engine.

Signals (all verifiable, every recommendation stores its evidence):
  D  same director as titles on your lists (IMDb title.crew)       weight 2.0 per link
  S  JustWatch "similar titles" co-occurrence with your titles     weight 1.0 per link
  Q  quality prior: IMDb rating & votes (IMDb datasets)
Liked watched titles count x3, watchlist titles x1.
Target size = 2 x number of watchlist titles (as requested).
"""
import json
import math
import os
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(__file__))
import jw  # noqa: E402

ROOT = jw.ROOT
SLIM = os.path.join(ROOT, "cache", "imdb", "slim.json")


def main():
    res = json.load(open(os.path.join(ROOT, "data", "resolved.json"), encoding="utf-8"))
    nodes = json.load(open(os.path.join(ROOT, "cache", "nodes.json"), encoding="utf-8"))
    imdb = json.load(open(SLIM))
    rat, crew, basics = imdb["rat"], imdb["crew"], imdb["basics"]

    weight = {}
    for r in res["watchlist"]:
        if r["id"]:
            weight[r["id"]] = max(weight.get(r["id"], 0), 1.0)
    for r in res["watched"]:
        if r["id"]:
            lk = r["seed"].get("liked")
            weight[r["id"]] = 3.0 if lk == "1" else (-1.5 if lk == "-1" else 1.0)
    own_imdb = {}
    for nid in weight:
        n = nodes.get(nid)
        if n and n["content"]["externalIds"].get("imdbId"):
            own_imdb[n["content"]["externalIds"]["imdbId"]] = nid
    target = 2 * len(res["watchlist"])

    # --- D: director links
    dir_w = defaultdict(float)
    dir_src = defaultdict(list)
    for tt, nid in own_imdb.items():
        for d in crew.get(tt, []):
            dir_w[d] += weight[nid]
            dir_src[d].append(nodes[nid]["content"]["title"])
    by_dir = defaultdict(list)
    for tt, ds in crew.items():
        for d in ds:
            if d in dir_w:
                by_dir[d].append(tt)

    cand = defaultdict(lambda: {"score": 0.0, "dir": set(), "dir_ids": set(), "sim": set()})
    for d, tts in by_dir.items():
        if dir_w[d] <= 0:
            continue
        for tt in tts:
            b = basics.get(tt)
            if not b or tt in own_imdb or b["type"] not in ("movie", "tvMiniSeries"):
                continue
            if b["adult"] == "1" or tt not in rat:
                continue
            r, v = rat[tt]
            if r < 6.9 or v < 8000:
                continue
            c = cand[tt]
            c["score"] += 2.0 * dir_w[d]
            c["dir_ids"].add(d)
            c["dir"].update(dir_src[d][:3])

    # --- S: JustWatch similar titles
    sim_titles = {}
    for nid, w in weight.items():
        if w <= 0:
            continue
        try:
            sims = jw.similar(nid, 12)
        except RuntimeError:
            continue
        for s in sims:
            sim_titles[s["id"]] = s
            key = "jw:" + s["id"]
            c = cand[key]
            c["score"] += 1.0 * w
            c["sim"].add(nodes[nid]["content"]["title"] if nid in nodes else nid)
    # map jw similar ids to imdb (need details) -> merged later in build
    out = []
    for k, c in cand.items():
        if k.startswith("jw:"):
            jid = k[3:]
            if jid in weight:
                continue
            q = 0.0
            out.append({"key": k, "jw": jid, "imdb": None, "score": c["score"], "q": q,
                        "dir": sorted(c["dir"]), "sim": sorted(c["sim"]), "dir_ids": []})
        else:
            r, v = rat[k]
            q = (r - 7.0) * 0.8 + math.log10(v) * 0.3
            out.append({"key": k, "jw": None, "imdb": k, "score": c["score"], "q": q,
                        "dir": sorted(c["dir"]), "sim": sorted(c["sim"]), "dir_ids": sorted(c["dir_ids"]),
                        "title": basics[k]["title"], "year": basics[k]["year"]})
    json.dump(out, open(os.path.join(ROOT, "cache", "rec_candidates.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print("candidates", len(out), "target", target)


if __name__ == "__main__":
    main()
