"""Orchestrator. Daily: refresh offers + TV + rebuild. Full (weekly / on user change):
apply user state, re-resolve, recompute recommendations, Wikidata, palettes.

Each stage is fault tolerant: if a source is down the previous data is kept
and the portal keeps working."""
import csv
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PY = sys.executable
FULL = os.environ.get("KINOMAN_FULL", "false").lower() == "true" or "--full" in sys.argv


def stage(name, *args, env=None, required=False):
    print(f"\n=== {name} ===", flush=True)
    r = subprocess.run([PY, os.path.join(ROOT, "pipeline", name), *args], env={**os.environ, **(env or {})})
    if r.returncode and required:
        sys.exit(r.returncode)
    return r.returncode == 0


def apply_user_state():
    """Fold the synced browser state (user/state.json) back into the seeds so the
    recommendation engine learns from ratings and confirmations."""
    p = os.path.join(ROOT, "user", "state.json")
    if not os.path.exists(p):
        return
    st = json.load(open(p, encoding="utf-8"))
    res = json.load(open(os.path.join(ROOT, "data", "resolved.json"), encoding="utf-8"))
    nodes = json.load(open(os.path.join(ROOT, "cache", "nodes.json"), encoding="utf-8"))
    rows = []
    # schema v2 stores ratings 1-100; v1 stored 1-10
    scale = 1 if int(st.get("v") or 1) >= 2 else 10

    def r100(x):
        try:
            return max(1, min(100, round(float(x) * scale))) if x not in (None, "") else 0
        except (TypeError, ValueError):
            return 0

    def liked_of(u_liked, r):
        return "1" if (u_liked == 1 or r >= 70) else ("-1" if u_liked == -1 or (r and r <= 40) else "")
    for fid, u in (st.get("films") or {}).items():
        if u.get("status") != "watched" or fid not in nodes:
            continue
        c = nodes[fid]["content"]
        r = r100(u.get("rating"))
        rows.append({"title": c.get("originalTitle") or c["title"], "year": c.get("originalReleaseYear") or "", "kind": nodes[fid]["objectType"],
                     "liked": liked_of(u.get("liked"), r), "rating": r or "", "note": "z portalu (user/state.json)", "source": "portal", "jw_id": fid})
    for a in st.get("additions") or []:
        r = r100(a.get("rating"))
        rows.append({"title": a["title"], "year": a.get("year") or "", "kind": "MOVIE",
                     "liked": liked_of(None, r), "rating": r or "",
                     "note": f"import: {a.get('source', 'portal')}", "source": a.get("source", "portal"), "jw_id": ""})
    if rows:
        path = os.path.join(ROOT, "seed", "watched_portal.csv")
        with open(path, "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
        print("watched from portal:", len(rows))
    conf = st.get("confirm") or {}
    if conf:
        json.dump(conf, open(os.path.join(ROOT, "seed", "confirmations.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    if not stage("monthly.py"):
        print("::warning::Nie udało się pobrać nowości. Ponowienie podczas następnej aktualizacji.")
    if FULL:
        apply_user_state()
        stage("resolve.py")
    stage("details.py")
    if FULL:
        stage("imdb_slim.py")
        if stage("recs.py"):
            stage("select_recs.py")
            stage("details.py")
        stage("wikidata.py")
        stage("people.py")
        stage("palette.py")
    stage("build.py", required=True)      # refresh tv_index for new titles
    stage("tv.py")
    stage("build.py", required=True)
