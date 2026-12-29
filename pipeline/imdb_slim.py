"""Download IMDb non-commercial datasets (ratings, crew, basics) and keep a slim
subset: titles with >= 3000 votes plus all portal titles."""
import csv
import gzip
import json
import os
import sys

import requests

sys.path.insert(0, os.path.dirname(__file__))
from jw import ROOT  # noqa: E402

D = os.path.join(ROOT, "cache", "imdb")
os.makedirs(D, exist_ok=True)


def get(name):
    p = os.path.join(D, name + ".tsv.gz")
    with requests.get(f"https://datasets.imdbws.com/{name}.tsv.gz", stream=True, timeout=120) as r:
        r.raise_for_status()
        with open(p, "wb") as f:
            for ch in r.iter_content(1 << 20):
                f.write(ch)
    return p


if __name__ == "__main__":
    csv.field_size_limit(10**9)
    nodes = json.load(open(os.path.join(ROOT, "cache", "nodes.json"), encoding="utf-8"))
    ours = {n["content"]["externalIds"].get("imdbId") for n in nodes.values()}
    rat, crew, basics = {}, {}, {}
    with gzip.open(get("title.ratings"), "rt", encoding="utf-8") as f:
        next(f)
        for line in f:
            t, r, v = line.rstrip("\n").split("\t")
            if int(v) >= 3000:
                rat[t] = (float(r), int(v))
    with gzip.open(get("title.crew"), "rt", encoding="utf-8") as f:
        next(f)
        for line in f:
            t, d, _ = line.rstrip("\n").split("\t")
            if d != "\\N" and (t in rat or t in ours):
                crew[t] = d.split(",")
    with gzip.open(get("title.basics"), "rt", encoding="utf-8") as f:
        next(f)
        for line in f:
            p = line.rstrip("\n").split("\t")
            if p[0] in rat or p[0] in ours:
                basics[p[0]] = dict(type=p[1], title=p[2], orig=p[3], adult=p[4], year=p[5], runtime=p[7], genres=p[8])
    json.dump(dict(rat=rat, crew=crew, basics=basics), open(os.path.join(D, "slim.json"), "w"))
    print("imdb slim", len(rat), len(crew), len(basics))
