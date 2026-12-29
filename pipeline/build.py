"""Stage 8: assemble data/kinoman.js (window.KINOMAN) consumed by the static site.

Works from file:// (no fetch needed) and on GitHub Pages. Every derived fact
carries a `src` URL so the UI can show where it comes from.
"""
import datetime as dt
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
from jw import ROOT  # noqa: E402

J = lambda *p: os.path.join(ROOT, *p)  # noqa: E731


def load(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


MON = {"FLATRATE": "sub", "FREE": "free", "ADS": "free", "RENT": "rent", "BUY": "buy", "CINEMA": "cinema", "FAST": "free"}
QUAL = {"_4K": 3, "4K": 3, "HD": 2, "SD": 1}


def compact_offers(offers):
    best = {}
    for o in offers or []:
        kind = MON.get(o["monetizationType"], o["monetizationType"].lower())
        key = (o["package"]["technicalName"], kind)
        q = QUAL.get(o.get("presentationType") or "SD", 1)
        cur = best.get(key)
        price = o.get("retailPriceValue")
        if cur is None or q > cur["_q"] or (price and cur.get("v") and price < cur["v"]):
            best[key] = {"k": kind, "p": o["package"]["clearName"], "t": o["package"]["technicalName"],
                         "i": o["package"]["icon"].replace("{profile}", "s100").replace("{format}", "webp"),
                         "u": o.get("standardWebURL"), "pr": o.get("retailPrice"), "v": price,
                         "to": o.get("availableTo"), "from": (o.get("availableFromTime") or "")[:10] or None, "q": (o.get("presentationType") or "").replace("_4K", "4K"), "_q": q}
    out = []
    for v in best.values():
        v.pop("_q")
        out.append({k: x for k, x in v.items() if x not in (None, "")})
    order = {"free": 0, "sub": 1, "rent": 2, "buy": 3, "cinema": 4}
    return sorted(out, key=lambda o: (order.get(o["k"], 9), o["p"]))


STOP = {"the", "a", "an", "of", "to", "be", "and", "in", "on", "i", "w", "z", "na", "do"}


def plausible(seed, c):
    import unicodedata
    def words(t):
        t = unicodedata.normalize("NFKD", (t or "").lower())
        t = "".join(ch for ch in t if not unicodedata.combining(ch))
        return {w for w in re.findall(r"[a-z0-9]+", t) if len(w) > 2 and w not in STOP}
    sw = words(seed["title"]) | words(seed.get("title_pl"))
    cw = words(c.get("title")) | words(c.get("original"))
    if seed.get("year") and c.get("year") and abs(int(seed["year"]) - int(c["year"])) > 2:
        return False
    return bool(sw & cw)


def rank_cands(seed, cands):
    keep = ("id", "title", "original", "year", "type", "path")
    good = [dict({k: c[k] for k in keep}, weak=False) for c in cands if plausible(seed, c)]
    if not good:
        return []
    rest = [dict({k: c[k] for k in keep}, weak=True) for c in cands if not plausible(seed, c) and c["type"] == "MOVIE" and c.get("year")]
    return (good + rest)[:6]


def film_record(n, wd, pal):
    c = n["content"]
    imdb = c["externalIds"].get("imdbId")
    w = wd.get(imdb, {}) if imdb else {}
    credits = c.get("credits") or []
    directors = [x["name"] for x in credits if x["role"] == "DIRECTOR"]
    cast = [{"n": x["name"], "c": x.get("characterName") or "", "id": x["personId"]} for x in credits if x["role"] == "ACTOR"][:12]
    sc = c.get("scoring") or {}
    rec = {
        "id": n["id"], "type": n["objectType"], "t": c["title"], "o": c.get("originalTitle") or c["title"],
        "y": c.get("originalReleaseYear"), "date": c.get("originalReleaseDate"), "rt": c.get("runtime"),
        "d": c.get("shortDescription"), "p": c.get("posterUrl"),
        "bd": [b["backdropUrl"] for b in (c.get("backdrops") or [])][:9],
        "g": [g["translation"] for g in c.get("genres") or [] if g.get("translation")],
        "c": c.get("productionCountries") or [], "age": c.get("ageCertification"),
        "imdb": imdb, "tmdb": c["externalIds"].get("tmdbId"), "jw": c.get("fullPath"),
        "sc": {k: v for k, v in {"imdb": sc.get("imdbScore"), "votes": sc.get("imdbVotes"), "tmdb": sc.get("tmdbScore"),
                                  "tomato": sc.get("tomatoMeter"), "fresh": sc.get("certifiedFresh"),
                                  "jw": round(sc["jwRating"] * 100) if sc.get("jwRating") else None}.items() if v is not None},
        "dir": directors, "cast": cast, "dirIds": [x["personId"] for x in credits if x["role"] == "DIRECTOR"],
        "yt": [x["externalId"] for x in c.get("clips") or [] if x.get("provider") == "YOUTUBE"][:3],
        "seasons": n.get("totalSeasonCount"), "of": compact_offers(n.get("offers")),
    }
    if w:
        rec["wd"] = w
    if pal:
        rec["pal"] = {"c": [[x["hex"], x["share"], x["name"]] for x in pal["colors"]], "dom": pal["dominant"],
                      "sat": pal["saturation"], "bri": pal["brightness"]}
    return {k: v for k, v in rec.items() if v not in (None, [], {}, "")}


def trivia(films, people, tv):
    """Build a pool of verified, sourced facts. Each fact: k(category), x(text), id, src."""
    out = []
    fmt_money = lambda v: f"{float(v) / 1e6:.0f} mln" if float(v) >= 1e6 else f"{float(v):,.0f}".replace(",", " ")  # noqa: E731
    for f in films.values():
        t, w = f["t"], f.get("wd", {})
        wdurl = f"https://www.wikidata.org/wiki/{w['qid']}" if w.get("qid") else None
        if w.get("oscars"):
            lst = ", ".join(x.replace("Oscar za ", "") for x in w.get("oscar_list", [])[:4])
            out.append({"k": "Oscary", "id": f["id"], "src": wdurl,
                        "x": f"„{t}” ({f.get('y')}) ma na koncie {w['oscars']} Oscar{'a' if w['oscars']==1 else 'y' if w['oscars']<5 else 'ów'}"
                             + (f" i {w['oscar_noms']} nominacji" if w.get("oscar_noms") else "") + (f" — m.in. {lst}." if lst else ".")})
        elif w.get("oscar_noms"):
            out.append({"k": "Oscary", "id": f["id"], "src": wdurl,
                        "x": f"„{t}” zdobył {w['oscar_noms']} nominacj{'ę' if w['oscar_noms']==1 else 'e' if w['oscar_noms']<5 else 'i'} do Oscara, ale żadnej statuetki."})
        if w.get("budget") and w.get("budgetUnit"):
            out.append({"k": "Budżet", "id": f["id"], "src": wdurl,
                        "x": f"Budżet filmu „{t}” wyniósł {fmt_money(w['budget'])} ({w['budgetUnit']})."})
        if w.get("locations"):
            out.append({"k": "Plan zdjęciowy", "id": f["id"], "src": wdurl,
                        "x": f"„{t}” kręcono m.in. w tych miejscach: {', '.join(w['locations'][:4])}."})
        if w.get("based_on"):
            out.append({"k": "Pierwowzór", "id": f["id"], "src": wdurl,
                        "x": f"„{t}” powstał na podstawie: {', '.join(w['based_on'])}."})
        if w.get("bw"):
            out.append({"k": "Czerń i biel", "id": f["id"], "src": wdurl, "x": f"„{t}” ({f.get('y')}) jest filmem czarno-białym."})
        for cst in f.get("cast", [])[:2]:
            if cst["c"] and not re.search(r"\b(self|himself|herself|themselves|narrator|sam|siebie|voice)\b", cst["c"], re.I):
                out.append({"k": "Obsada", "id": f["id"], "src": "https://www.justwatch.com" + f.get("jw", ""),
                            "x": f"{cst['n']} gra w „{t}” postać: {cst['c']}."})
        if f.get("pal"):
            out.append({"k": "Kolor", "id": f["id"], "src": None,
                        "x": f"Pomiar kadrów „{t}”: dominuje {f['pal']['dom']}; średnie nasycenie {round(f['pal']['sat']*100)}%, jasność {round(f['pal']['bri']*100)}%.",
                        "pal": f["pal"]["c"]})
        if f.get("sc", {}).get("tomato") is not None and f["sc"].get("imdb"):
            out.append({"k": "Oceny", "id": f["id"], "src": f"https://www.imdb.com/title/{f['imdb']}/" if f.get("imdb") else None,
                        "x": f"„{t}”: IMDb {f['sc']['imdb']}/10 przy {int(f['sc'].get('votes', 0)):,} głosach".replace(",", " ")
                             + f", Tomatometer {f['sc']['tomato']}%."})
        for o in f.get("of", []):
            if o.get("to") and o["k"] in ("sub", "free"):
                out.append({"k": "Znika z platformy", "id": f["id"], "src": o.get("u"), "date_to": o["to"],
                            "x": f"„{t}” jest w {o['p']} do {o['to']}."})
    return out


def main():
    res = load(J("data", "resolved.json"), {"watchlist": [], "watched": []})
    nodes = load(J("cache", "nodes.json"), {})
    wd = load(J("cache", "wikidata.json"), {})
    pals = load(J("data", "palettes.json"), {})
    recs = load(J("data", "recs.json"), [])
    tv = load(J("data", "tv.json"), {"airings": []})
    people = load(J("cache", "people.json"), {})

    films, unresolved = {}, []
    for r in res["watchlist"]:
        s = r["seed"]
        if not r["id"] or r["id"] not in nodes:
            unresolved.append({"title": s["title"], "title_pl": s["title_pl"], "year": s["year"], "how": r["how"],
                               "instagram": s.get("instagram"), "note": s.get("note"),
                               "cands": rank_cands(s, r.get("candidates", []))})
            continue
        f = films.setdefault(r["id"], film_record(nodes[r["id"]], wd, pals.get(r["id"])))
        f.setdefault("lists", []).append("watchlist")
        f["src"] = {"ig": [u for u in (s.get("instagram") or "").split(";") if u.strip()], "from": s.get("sources"),
                    "how": r["how"], "why": r.get("override_reason"), "cinobo": s.get("cinobo") or None,
                    "yt": s.get("youtube") or None, "ig_title": s["title"]}
    for r in res["watched"]:
        if r["id"] and r["id"] in nodes:
            f = films.setdefault(r["id"], film_record(nodes[r["id"]], wd, pals.get(r["id"])))
            f.setdefault("lists", []).append("seed_watched")
            f["seed"] = {"liked": r["seed"].get("liked") == "1", "note": r["seed"].get("note")}
    for i, m in enumerate(recs):
        if m["jw"] in nodes and m["jw"] not in films:
            f = films[m["jw"]] = film_record(nodes[m["jw"]], wd, pals.get(m["jw"]))
            f["lists"] = ["rec"]
            f["rec"] = {"rank": i + 1, "score": round(m["final"], 2), "dir": m["dir"], "sim": m["sim"][:6],
                        "imdb": m.get("imdb_rating"), "votes": m.get("imdb_votes")}
    for f in films.values():
        if not f.get("p"):
            f.pop("p", None)
    tv_air = [a for a in tv.get("airings", []) if a["id"] in films]
    data = {
        "generated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="minutes"),
        "films": films, "unresolved": unresolved, "tv": {**{k: v for k, v in tv.items() if k != "airings"}, "airings": tv_air},
        "trivia": trivia(films, people, tv), "people": people,
        "counts": {"watchlist": sum("watchlist" in f["lists"] for f in films.values()) + len(unresolved),
                   "rec": sum("rec" in f["lists"] for f in films.values())},
    }
    js = "window.KINOMAN=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
    open(J("data", "kinoman.js"), "w", encoding="utf-8").write(js)
    # index used by the TV matcher
    idx = [{"id": f["id"], "title": f["t"], "original": f["o"], "year": f.get("y")} for f in films.values()]
    json.dump(idx, open(J("data", "tv_index.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print("films", len(films), "unresolved", len(unresolved), "trivia", len(data["trivia"]), "tv", len(tv_air),
          "size", round(len(js) / 1024), "KB")


if __name__ == "__main__":
    main()
