"""Stage 1: map every seed title to a JustWatch node.

Order of trust: explicit JustWatch path verified earlier (Nov 2026 report)
-> documented override -> exact title + year search -> unique exact title.
Anything else is stored as unresolved with candidates for the user to confirm.
"""
import csv
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import jw  # noqa: E402

ROOT = jw.ROOT


def load(name):
    p = os.path.join(ROOT, "seed", name)
    if not os.path.exists(p):
        return []
    with open(p, encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def resolve_row(title, year, alt=(), path=None, kind=None):
    if path:
        n = jw.by_path(path)
        if n:
            return {"id": n["id"], "how": "justwatch_path", "path": path}
    nid, how, cands = jw.match(title, year or None, alt, kind)
    return {"id": nid, "how": how, "candidates": cands[:6]}


def main():
    overrides = {o["title"]: o for o in load("overrides.csv")}
    cpath = os.path.join(ROOT, "seed", "confirmations.json")
    confirm = json.load(open(cpath, encoding="utf-8")) if os.path.exists(cpath) else {}
    out = {"watchlist": [], "watched": []}
    for r in load("watchlist.csv"):
        o = overrides.get(r["title"])
        if confirm.get(r["title"]) and confirm[r["title"]] != "none":
            res = {"id": confirm[r["title"]], "how": "user_confirmed"}
        elif o:
            res = resolve_row(o["search_as"], o["year"], (r["title_pl"],))
            res["how"] = "override:" + res["how"]
            res["override_reason"] = o["reason"]
        else:
            res = resolve_row(r["title"], r["year"], (r["title_pl"],), r["jw_path"] or None)
        res["seed"] = r
        out["watchlist"].append(res)
        print(("OK " if res["id"] else "?? ") + r["title"], res["how"], res.get("id"))
    seen = set()
    for r in load("watched.csv") + load("watched_portal.csv"):
        if r.get("jw_id"):
            res = {"id": r["jw_id"], "how": "portal"}
        else:
            res = resolve_row(r["title"], r["year"], (), None, r.get("kind") or None)
        if res["id"] in seen:
            continue
        seen.add(res["id"])
        res["seed"] = r
        out["watched"].append(res)
        print(("OK " if res["id"] else "?? ") + r["title"], res["how"], res.get("id"))
    with open(os.path.join(ROOT, "data", "resolved.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
