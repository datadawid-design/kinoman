#!/usr/bin/env bash
# Builds a copy of the static site for the Perplexity preview (in-memory storage adapter).
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="${1:-$ROOT/../kinoman-site}"
rm -rf "$OUT"; mkdir -p "$OUT/data"
cp -r "$ROOT/index.html" "$ROOT/manifest.webmanifest" "$ROOT/assets" "$OUT/"
cp "$ROOT/data/kinoman.js" "$OUT/data/"
cp "$ROOT/data/monthly.js" "$OUT/data/"
cat > "$OUT/assets/js/store.js" <<'JS'
/* Preview storage adapter: in-memory only (session). */
(function () { const m = {}; window.KStore = { get: (k) => (k in m ? m[k] : null), set: (k, v) => { m[k] = String(v); }, del: (k) => { delete m[k]; }, persistent: false }; document.documentElement.dataset.theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; })();
JS
sed -i 's#if ("serviceWorker" in navigator#if (false \&\& "serviceWorker" in navigator#' "$OUT/assets/js/app.js"
echo "preview -> $OUT"
