"""Stage 7: measured colour palettes of film stills (not opinions).

For each title the first 4 JustWatch backdrops are downloaded (640px), merged
and quantised (median cut) to 6 colours. We store hex, share of pixels and a
Polish colour name derived from HSV, so quiz answers are reproducible.
"""
import colorsys
import io
import json
import os
import sys

import requests
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from jw import ROOT, img  # noqa: E402

CACHE = os.path.join(ROOT, "cache", "palette")
os.makedirs(CACHE, exist_ok=True)


def name_pl(rgb):
    r, g, b = [x / 255 for x in rgb]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    h *= 360
    if v < 0.16:
        return "czerń"
    if s < 0.14:
        return "biel" if v > 0.85 else "szarość"
    if s < 0.35 and v > 0.55 and 20 <= h <= 60:
        return "beż"
    if h < 15 or h >= 345:
        return "czerwień" if v > 0.35 else "bordo"
    if h < 40:
        return "pomarańcz" if v > 0.55 else "brąz"
    if h < 68:
        return "żółć" if v > 0.5 else "oliwka"
    if h < 160:
        return "zieleń"
    if h < 195:
        return "turkus"
    if h < 245:
        return "błękit" if v > 0.5 else "granat"
    if h < 290:
        return "fiolet"
    return "róż" if v > 0.5 else "purpura"


def palette_for(fid, backdrops):
    p = os.path.join(CACHE, fid + ".json")
    if os.path.exists(p):
        return json.load(open(p))
    tiles = []
    for b in backdrops[:4]:
        try:
            r = requests.get(img(b, "s640", "jpg"), timeout=30)
            if r.status_code == 200:
                tiles.append(Image.open(io.BytesIO(r.content)).convert("RGB").resize((160, 90)))
        except Exception:  # noqa: BLE001
            continue
    if not tiles:
        return None
    canvas = Image.new("RGB", (160, 90 * len(tiles)))
    for i, t in enumerate(tiles):
        canvas.paste(t, (0, 90 * i))
    q = canvas.quantize(colors=6, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()[:18]
    counts = sorted(q.getcolors(), reverse=True)
    total = sum(c for c, _ in counts)
    cols = []
    for c, idx in counts:
        rgb = tuple(pal[idx * 3: idx * 3 + 3])
        cols.append({"hex": "#%02x%02x%02x" % rgb, "share": round(c / total, 3), "name": name_pl(rgb)})
    # dominant *named* colour family, weighted by share, ignoring black/grey
    fam = {}
    for c in cols:
        fam[c["name"]] = fam.get(c["name"], 0) + c["share"]
    chroma = {k: v for k, v in fam.items() if k not in ("czerń", "szarość", "biel")}
    dom = max(chroma or fam, key=lambda k: (chroma or fam)[k])
    avg_s = sum(colorsys.rgb_to_hsv(*[int(c["hex"][i:i + 2], 16) / 255 for i in (1, 3, 5)])[1] * c["share"] for c in cols)
    avg_v = sum(colorsys.rgb_to_hsv(*[int(c["hex"][i:i + 2], 16) / 255 for i in (1, 3, 5)])[2] * c["share"] for c in cols)
    out = {"colors": cols, "dominant": dom, "families": fam, "saturation": round(avg_s, 3),
           "brightness": round(avg_v, 3), "stills": len(tiles)}
    json.dump(out, open(p, "w"))
    return out


if __name__ == "__main__":
    nodes = json.load(open(os.path.join(ROOT, "cache", "nodes.json"), encoding="utf-8"))
    out = {}
    for i, (fid, n) in enumerate(nodes.items()):
        bd = [b["backdropUrl"] for b in n["content"].get("backdrops") or []]
        r = palette_for(fid, bd)
        if r:
            out[fid] = r
        if i % 50 == 0:
            print(i, flush=True)
    json.dump(out, open(os.path.join(ROOT, "data", "palettes.json"), "w"), ensure_ascii=False)
    print("palettes", len(out))
