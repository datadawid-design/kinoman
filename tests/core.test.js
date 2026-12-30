/* Run: node tests/core.test.js  — logic tests for the watched/rating system (no browser needed) */
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
function boot(initial) {
  const mem = {}; if (initial) mem["kinoman.v1"] = JSON.stringify(initial);
  const listeners = {};
  const document = { dispatchEvent() {}, addEventListener(t, f) { (listeners[t] ||= []).push(f); }, removeEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { appendChild() {}, remove() {}, setAttribute() {} }; }, body: { appendChild() {} }, documentElement: { dataset: {} }, activeElement: { tagName: "BODY" } };
  const window = { KStore: { get: (k) => (k in mem ? mem[k] : null), set: (k, v) => (mem[k] = String(v)), del: (k) => delete mem[k], persistent: true } };
  const films = {
    a: { id: "a", t: "Alfa", o: "Alpha", y: 2001, lists: ["watchlist"], sc: { imdb: 7.5, votes: 900 }, g: ["Dramat"], dir: ["X"] },
    b: { id: "b", t: "Beta", y: 2002, lists: ["rec"], rec: { rank: 1 }, sc: { imdb: 6.0, votes: 500 }, g: ["Dramat"], dir: ["X"] },
    c: { id: "c", t: "Gamma", y: 1999, lists: ["seed_watched"], seed: { liked: true }, sc: { votes: 100 } },
  };
  window.KINOMAN = { films, unresolved: [], tv: { airings: [] }, trivia: [], people: {} };
  Object.assign(window, { window, document, CustomEvent: function () {}, setTimeout, clearTimeout, matchMedia: () => ({ matches: false }), TextEncoder, TextDecoder, atob, btoa });
  const ctx = vm.createContext(window);
  ["assets/js/core.js", "assets/js/ratings.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f }));
  return { K: window.K, mem };
}
const eq = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b)); // objects come from another vm realm
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("v1 ratings 1–10 migrate to 1–100", () => {
  const { K } = boot({ v: 1, films: { a: { status: "watched", rating: 8 } }, additions: [{ title: "Drive", rating: 9 }] });
  assert.strictEqual(K.rating(K.films.a), 80); assert.strictEqual(K.state.additions[0].rating, 90); assert.strictEqual(K.state.v, 2);
});
t("v2 ratings stay and are clamped", () => {
  const { K } = boot({ v: 2, films: { a: { status: "watched", rating: 140 }, b: { rating: 0 } } });
  assert.strictEqual(K.rating(K.films.a), 100); assert.strictEqual(K.rating(K.films.b), null);
});
t("garbage input does not crash migrate", () => {
  const { K } = boot(); const s = K.migrate({ films: { a: null, b: "x", c: { status: "bogus", rating: "abc" } }, additions: "no" });
  eq(Object.keys(s.films), []); eq(s.additions, []);
});
t("rating marks watched with today's date", () => {
  const { K } = boot(); K.markWatched("a", { rating: 77 });
  assert.strictEqual(K.status(K.films.a), "watched"); assert.strictEqual(K.rating(K.films.a), 77); assert.strictEqual(K.u("a").watchedAt, K.todayISO());
});
t("toggle + undo restores rating and date", () => {
  const { K } = boot(); K.markWatched("a", { rating: 66, date: "2026-01-02" }); K.toggleWatched("a");
  assert.strictEqual(K.status(K.films.a), "want"); assert.strictEqual(K.rating(K.films.a), null);
  K.undo(); assert.strictEqual(K.rating(K.films.a), 66); assert.strictEqual(K.u("a").watchedAt, "2026-01-02");
});
t("unmarking a seed-watched title really unmarks it", () => {
  const { K } = boot(); assert.strictEqual(K.status(K.films.c), "watched"); K.toggleWatched("c"); assert.strictEqual(K.status(K.films.c), "none");
});
t("rewatch archives previous viewing with its rating", () => {
  const { K } = boot(); K.markWatched("a", { rating: 70, date: "2020-05-05" }); K.rewatch("a", "2026-12-30");
  assert.strictEqual(K.viewCount(K.films.a), 2); eq(K.views(K.films.a)[0], { d: "2020-05-05", r: 70 }); assert.strictEqual(K.u("a").watchedAt, "2026-12-30");
});
t("bands cover every value 1–100", () => {
  const { K } = boot(); for (let r = 1; r <= 100; r++) assert.ok(K.band(r), "band for " + r);
  assert.strictEqual(K.band(100).n, "Arcydzieło"); assert.strictEqual(K.band(50).n, "Przeciętny"); assert.strictEqual(K.band(1).n, "Strata czasu");
});
t("ranking weight maps 1–100 onto −4.9…+5", () => {
  const { K } = boot(); K.markWatched("a", { rating: 100 }); K.markWatched("b", { rating: 10 });
  assert.strictEqual(K.filmWeight(K.films.a).w, 5); assert.strictEqual(K.filmWeight(K.films.b).w, -4);
});
t("merge: newer change per title wins, tombstones win when newer", () => {
  const { K } = boot();
  const local = { v: 2, films: { a: { status: "watched", rating: 50, ts: 200 }, b: { ts: 300, cleared: 1 } } };
  const remote = { v: 2, films: { a: { status: "watched", rating: 90, ts: 100 }, b: { status: "watched", rating: 40, ts: 250 }, c: { rating: 60, ts: 50 } } };
  const m = K.mergeStates(local, remote);
  assert.strictEqual(m.films.a.rating, 50); assert.ok(m.films.b.cleared); assert.strictEqual(m.films.c.rating, 60);
});
t("merge accepts an old v1 backup", () => {
  const { K } = boot(); const m = K.mergeStates({ v: 2, films: {} }, { v: 1, films: { a: { status: "watched", rating: 7, ts: 1 } } });
  assert.strictEqual(m.films.a.rating, 70);
});
t("duel: lower-rated winner is lifted just above the loser; undo works", () => {
  const { K } = boot(); K.markWatched("a", { rating: 70 }); K.markWatched("b", { rating: 74 });
  const msg = K.R.resolveDuel(K.films.a, K.films.b); assert.ok(msg); assert.strictEqual(K.rating(K.films.a), 75);
  K.R.undoDuel(); assert.strictEqual(K.rating(K.films.a), 70);
  K.markWatched("a", { rating: 100 }); K.markWatched("b", { rating: 100 }); K.R.resolveDuel(K.films.a, K.films.b); assert.strictEqual(K.rating(K.films.b), 99);
});
t("queues: to-rate and to-ask", () => {
  const { K } = boot(); K.markWatched("a"); eq(K.R.toRate().map((f) => f.id).sort(), ["a", "c"]);
  eq(K.R.toAsk().map((f) => f.id), ["b"]);
});
t("stats", () => {
  const { K } = boot(); K.markWatched("a", { rating: 80 }); K.markWatched("b", { rating: 60 });
  const S = K.R.stats(); assert.strictEqual(S.st.mean, 70); assert.strictEqual(S.st.median, 70); assert.strictEqual(S.dImdb, (80 - 75 + 60 - 60) / 2);
});
t("persisted state survives reload", () => {
  const a = boot(); a.K.markWatched("a", { rating: 42 }); const saved = JSON.parse(a.mem["kinoman.v1"]);
  const b = boot(saved); assert.strictEqual(b.K.rating(b.K.films.a), 42);
});
console.log(`\n${n} tests passed`);
