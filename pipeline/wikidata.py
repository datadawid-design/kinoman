"""Stage 3: enrich titles from Wikidata (CC0) using IMDb IDs as the join key.

Gives IDs for ~15 film portals, Wikipedia articles, Oscar wins/nominations,
filming locations, source material, budget, colour process. Every fact keeps
its Wikidata QID so the UI can link to the exact statement.
"""
import json
import os
import time

import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "https://query.wikidata.org/sparql"
H = {"Accept": "application/sparql-results+json", "User-Agent": "KinomanPortal/1.0 (personal, github)"}

PROPS = {
    "filmweb": "P5032", "letterboxd": "P6127", "rt": "P1258", "metacritic": "P1712",
    "mubi": "P7299", "filmaffinity": "P480", "allocine": "P1265", "kinopoisk": "P2603",
    "douban": "P4529", "trakt": "P8013", "tmdb": "P4947", "tmdb_tv": "P4983",
    "criterion": "P9550", "boxofficemojo": "P1237", "allmovie": "P1562", "ofdb": "P3138",
}


def sparql(q):
    for a in range(5):
        r = requests.post(URL, data={"query": q}, headers=H, timeout=90)
        if r.status_code == 200:
            return r.json()["results"]["bindings"]
        time.sleep(5 * (a + 1))
    raise RuntimeError(f"wikidata {r.status_code}")


def chunks(xs, n):
    for i in range(0, len(xs), n):
        yield xs[i:i + n]


def enrich(imdb_ids):
    out = {}
    for part in chunks(sorted(set(imdb_ids)), 60):
        vals = " ".join(f'"{i}"' for i in part)
        sel = " ".join(f"(SAMPLE(?{k}) AS ?{k}_)" for k in PROPS)
        opt = " ".join(f"OPTIONAL {{ ?f wdt:{p} ?{k} . }}" for k, p in PROPS.items())
        q = f"""SELECT ?imdb ?f {sel} (SAMPLE(?plwiki) AS ?plwiki_) (SAMPLE(?enwiki) AS ?enwiki_)
          (SAMPLE(?bw) AS ?bw_) (SAMPLE(?budget) AS ?budget_) (SAMPLE(?budgetUnitLabel) AS ?budgetUnit_)
          WHERE {{ VALUES ?imdb {{ {vals} }} ?f wdt:P345 ?imdb . {opt}
          OPTIONAL {{ ?plwiki schema:about ?f; schema:isPartOf <https://pl.wikipedia.org/> . }}
          OPTIONAL {{ ?enwiki schema:about ?f; schema:isPartOf <https://en.wikipedia.org/> . }}
          OPTIONAL {{ ?f wdt:P462 wd:Q838368 . BIND(true AS ?bw) }}
          OPTIONAL {{ ?f p:P2130/psv:P2130 [wikibase:quantityAmount ?budget; wikibase:quantityUnit ?bu] .
                     ?bu rdfs:label ?budgetUnitLabel FILTER(lang(?budgetUnitLabel)="pl") }}
          }} GROUP BY ?imdb ?f"""
        for b in sparql(q):
            rec = {"qid": b["f"]["value"].rsplit("/", 1)[1]}
            for k in list(PROPS) + ["plwiki", "enwiki", "bw", "budget", "budgetUnit"]:
                v = b.get(k + "_")
                if v:
                    rec[k] = v["value"]
            prev = out.get(b["imdb"]["value"])
            if not prev or len(rec) > len(prev):
                out[b["imdb"]["value"]] = rec
        time.sleep(1)
    qids = {v["qid"]: k for k, v in out.items()}
    for part in chunks(sorted(qids), 80):
        vals = " ".join(f"wd:{q}" for q in part)
        q = f"""SELECT ?f (COUNT(DISTINCT ?w) AS ?wins) (COUNT(DISTINCT ?n) AS ?noms)
          (GROUP_CONCAT(DISTINCT ?wl; separator="|") AS ?winsL) WHERE {{ VALUES ?f {{ {vals} }}
          OPTIONAL {{ ?f wdt:P166 ?w . ?w wdt:P31|wdt:P279 wd:Q19020 . ?w rdfs:label ?wl FILTER(lang(?wl)="pl") }}
          OPTIONAL {{ ?f wdt:P1411 ?n . ?n wdt:P31|wdt:P279 wd:Q19020 . }} }} GROUP BY ?f"""
        for b in sparql(q):
            imdb = qids[b["f"]["value"].rsplit("/", 1)[1]]
            out[imdb]["oscars"] = int(b["wins"]["value"])
            out[imdb]["oscar_noms"] = int(b["noms"]["value"])
            if b.get("winsL", {}).get("value"):
                out[imdb]["oscar_list"] = b["winsL"]["value"].split("|")
        q = f"""SELECT ?f (GROUP_CONCAT(DISTINCT ?ll; separator="|") AS ?locs) (GROUP_CONCAT(DISTINCT ?bl; separator="|") AS ?based)
          WHERE {{ VALUES ?f {{ {vals} }}
          OPTIONAL {{ ?f wdt:P915 ?l . ?l rdfs:label ?ll FILTER(lang(?ll)="pl") }}
          OPTIONAL {{ ?f wdt:P144 ?b . ?b rdfs:label ?bl FILTER(lang(?bl)="pl") }} }} GROUP BY ?f"""
        for b in sparql(q):
            imdb = qids[b["f"]["value"].rsplit("/", 1)[1]]
            if b.get("locs", {}).get("value"):
                out[imdb]["locations"] = b["locs"]["value"].split("|")[:6]
            if b.get("based", {}).get("value"):
                out[imdb]["based_on"] = b["based"]["value"].split("|")[:3]
        time.sleep(1)
    return out


def people(names_imdb):
    """Birth/death dates and portraits for directors (by IMDb nm IDs)."""
    out = {}
    for part in chunks(sorted(set(names_imdb)), 80):
        vals = " ".join(f'"{i}"' for i in part)
        q = f"""SELECT ?nm ?p ?pl ?birth ?death ?img ?fw WHERE {{ VALUES ?nm {{ {vals} }} ?p wdt:P345 ?nm .
          OPTIONAL {{ ?p wdt:P569 ?birth }} OPTIONAL {{ ?p wdt:P570 ?death }} OPTIONAL {{ ?p wdt:P18 ?img }}
          OPTIONAL {{ ?p wdt:P5033 ?fw }}
          OPTIONAL {{ ?p rdfs:label ?pl FILTER(lang(?pl)="pl") }} }}"""
        for b in sparql(q):
            nm = b["nm"]["value"]
            if nm in out:
                continue
            out[nm] = {k: b[k]["value"] for k in ("birth", "death", "img", "pl", "fw") if k in b}
            out[nm]["qid"] = b["p"]["value"].rsplit("/", 1)[1]
        time.sleep(1)
    return out


if __name__ == "__main__":
    nodes = json.load(open(os.path.join(ROOT, "cache", "nodes.json"), encoding="utf-8"))
    ids = [n["content"]["externalIds"]["imdbId"] for n in nodes.values() if n["content"]["externalIds"].get("imdbId")]
    wd = enrich(ids)
    json.dump(wd, open(os.path.join(ROOT, "cache", "wikidata.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(len(ids), "->", len(wd))
