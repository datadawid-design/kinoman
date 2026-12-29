"""Stage 2: download full JustWatch records (metadata, PL offers, credits,
stills) for every resolved title. Offers are refreshed when older than TTL."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import jw  # noqa: E402

TTL = float(os.environ.get("KINOMAN_OFFER_TTL", 20 * 3600))


def fetch_all(ids):
    out = {}
    for i, nid in enumerate(sorted(set(ids))):
        try:
            n = jw.by_id(nid, ttl=TTL)
        except RuntimeError as e:
            print("ERR", nid, e)
            continue
        if n:
            out[nid] = n
        if i % 25 == 0:
            print(f"{i}/{len(ids)}", flush=True)
    return out


if __name__ == "__main__":
    d = json.load(open(os.path.join(jw.ROOT, "data", "resolved.json"), encoding="utf-8"))
    ids = [r["id"] for r in d["watchlist"] + d["watched"] if r["id"]]
    extra = os.path.join(jw.ROOT, "data", "recs_ids.json")
    if os.path.exists(extra):
        ids += json.load(open(extra))
    nodes = fetch_all(ids)
    json.dump(nodes, open(os.path.join(jw.ROOT, "cache", "nodes.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print("nodes", len(nodes))
