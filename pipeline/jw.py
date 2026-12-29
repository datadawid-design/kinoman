"""JustWatch GraphQL client (Polish catalogue) with on-disk cache.

Only public, unauthenticated endpoints are used. Every response is cached in
cache/jw/ so re-runs are cheap and the pipeline is reproducible.
"""
import hashlib
import json
import os
import time
import unicodedata
import re

import requests

API = "https://apis.justwatch.com/graphql"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "cache", "jw")
os.makedirs(CACHE, exist_ok=True)
S = requests.Session()
S.headers.update({"Content-Type": "application/json", "User-Agent": "Kinoman/1.0 (personal film portal)"})

CONTENT = """
 title originalTitle originalReleaseYear originalReleaseDate runtime shortDescription posterUrl fullPath
 ageCertification productionCountries
 genres { shortName translation(language:"pl") }
 backdrops { backdropUrl }
 externalIds { imdbId tmdbId }
 scoring { imdbScore imdbVotes tmdbScore tmdbPopularity jwRating tomatoMeter certifiedFresh }
 credits { role name characterName personId }
 clips { externalId provider name }
 interactions { likelistAdditions dislikelistAdditions }
"""
OFFERS = """
 offers(country:PL, platform:WEB) {
   monetizationType presentationType retailPrice(language:"pl") retailPriceValue currency
   standardWebURL availableTo availableFromTime newElementCount
   package { clearName technicalName shortName icon }
 }
"""
NODE = f"""
 id objectType objectId
 content(country:PL, language:"pl") {{ {CONTENT} }}
 {OFFERS}
 ... on Show {{ totalSeasonCount }}
"""


def _post(query, variables=None, ttl=None, key=None):
    body = json.dumps({"query": query, "variables": variables or {}}, sort_keys=True)
    h = key or hashlib.sha1(body.encode()).hexdigest()
    path = os.path.join(CACHE, h + ".json")
    if os.path.exists(path):
        age = time.time() - os.path.getmtime(path)
        if ttl is None or age < ttl:
            with open(path, encoding="utf-8") as f:
                return json.load(f)
    for attempt in range(4):
        try:
            r = S.post(API, data=body, timeout=30)
            if r.status_code == 200:
                d = r.json()
                if "errors" in d and not d.get("data"):
                    raise RuntimeError(str(d["errors"])[:300])
                with open(path, "w", encoding="utf-8") as f:
                    json.dump(d, f, ensure_ascii=False)
                time.sleep(float(os.environ.get("KINOMAN_JW_DELAY", 0.6)))
                return d
            if r.status_code in (403, 429):
                time.sleep(float(os.environ.get("KINOMAN_JW_BACKOFF", 45)) * (attempt + 1))
                continue
        except (requests.RequestException, ValueError):
            pass
        time.sleep(3 * (attempt + 1))
    raise RuntimeError("JustWatch request failed")


def norm(s):
    s = unicodedata.normalize("NFKD", (s or "").lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.replace("ł", "l")
    s = re.sub(r"^(the|a|an)\s+", "", s)
    return re.sub(r"[^a-z0-9]+", "", s)


def by_path(path, ttl=None):
    q = f'query($p:String!){{ urlV2(fullPath:$p) {{ node {{ ... on MovieOrShow {{ {NODE} }} }} }} }}'
    try:
        d = _post(q, {"p": path}, ttl=ttl)
    except RuntimeError:
        return None
    return ((d.get("data") or {}).get("urlV2") or {}).get("node")


def by_id(node_id, ttl=None):
    q = f'query($id:ID!){{ node(id:$id) {{ ... on MovieOrShow {{ {NODE} }} }} }}'
    d = _post(q, {"id": node_id}, ttl=ttl, key="node_" + node_id)
    return (d.get("data") or {}).get("node")


def search(text, first=6):
    q = """query($q:String!,$n:Int!){ popularTitles(country:PL, first:$n, filter:{searchQuery:$q}) {
      edges { node { id objectType content(country:PL, language:"pl") { title originalTitle originalReleaseYear fullPath } } } } }"""
    d = _post(q, {"q": text, "n": first})
    return [e["node"] for e in d["data"]["popularTitles"]["edges"]]


def similar(node_id, first=12):
    q = """query($id:ID!,$n:Int!){ node(id:$id) { ... on MovieOrShow {
      ... on Movie { similarTitlesV2(country:PL, first:$n) { edges { node { id objectType content(country:PL, language:"pl") { title originalReleaseYear } } } } }
      ... on Show { similarTitlesV2(country:PL, first:$n) { edges { node { id objectType content(country:PL, language:"pl") { title originalReleaseYear } } } } }
    } } }"""
    d = _post(q, {"id": node_id, "n": first})
    n = (d.get("data") or {}).get("node") or {}
    return [e["node"] for e in (n.get("similarTitlesV2") or {}).get("edges", [])]


def match(title, year=None, alt_titles=(), kind=None):
    """Return (node_id, confidence, candidates). Never guesses: if several exact
    title matches exist and the year cannot disambiguate, returns None."""
    wanted = {norm(t) for t in (title, *alt_titles) if t}
    cands = []
    for t in [title, *alt_titles]:
        if not t:
            continue
        for n in search(t):
            c = n["content"]
            if kind and n["objectType"] != kind:
                continue
            if any(x["id"] == n["id"] for x in cands):
                continue
            cands.append({"id": n["id"], "type": n["objectType"], "title": c["title"],
                          "original": c["originalTitle"], "year": c["originalReleaseYear"],
                          "path": c["fullPath"],
                          "exact": norm(c["title"]) in wanted or norm(c["originalTitle"]) in wanted})
    exact = [c for c in cands if c["exact"]]
    if year:
        y = int(year)
        hit = [c for c in exact if c["year"] and abs(c["year"] - y) <= 1]
        if len(hit) == 1:
            return hit[0]["id"], "title+year", cands
        if len(hit) > 1:
            hit2 = [c for c in hit if c["year"] == y]
            if len(hit2) == 1:
                return hit2[0]["id"], "title+year", cands
        if hit:
            return None, "ambiguous", cands
        near = [c for c in exact if c["year"] and abs(c["year"] - y) <= 3]
        if len(near) == 1:
            return near[0]["id"], "title+year(±3)", cands
        return None, "not_found", cands
    if len(exact) == 1:
        twins = [c for c in cands if c is not exact[0] and norm(c["title"]) == norm(exact[0]["title"])]
        if not twins:
            return exact[0]["id"], "unique_title", cands
    return None, "ambiguous" if exact else "not_found", cands


def img(url, profile="s332", fmt="webp"):
    if not url:
        return None
    return "https://images.justwatch.com" + url.replace("{profile}", profile).replace("{format}", fmt)
