/* Kinoman service worker: app shell + data offline, posters cached on the fly */
const V = "kinoman-v4";
const SHELL = ["./", "index.html", "assets/css/app.css", "assets/fonts/fonts.css", "assets/js/core.js", "assets/js/ratings.js", "assets/js/quiz.js", "assets/js/app.js", "data/kinoman.js", "manifest.webmanifest", "assets/icon.svg"];
SHELL.push("assets/js/store.js", "data/monthly.js", "assets/js/monthly.js");
self.addEventListener("install", (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== "kinoman-img").map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.hostname === "images.justwatch.com") {
    e.respondWith(caches.open("kinoman-img").then(async (c) => { const hit = await c.match(e.request); if (hit) return hit; try { const r = await fetch(e.request); if (r.ok || r.type === "opaque") c.put(e.request, r.clone()); return r; } catch (err) { return hit || Response.error(); } }));
    return;
  }
  if (u.origin === location.origin) {
    // network first for data & code (fresh daily), cache fallback offline
    e.respondWith(fetch(new Request(e.request, { cache: "no-cache" })).then((r) => { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  }
});
