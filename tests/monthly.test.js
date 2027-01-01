const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = name => fs.readFileSync(path.join(__dirname, "..", name + ".js"), "utf8");
const scripts = ["data/kinoman", "data/monthly", "assets/js/monthly", "assets/js/core"].map(read);
function boot(mem, alter = () => {}) {
  const ctx = vm.createContext({
    KStore: { get: k => mem[k], set: (k, v) => mem[k] = v },
    document: { addEventListener() {} }
  });
  ctx.window = ctx;
  for (const code of scripts.slice(0, 3)) vm.runInContext(code, ctx);
  const catalog = new Set(Object.keys(ctx.KINOMAN.films));
  alter(ctx.KINOMAN_MONTHLY, ctx.KINOMAN.films);
  vm.runInContext(scripts[3], ctx);
  const { month, picks } = ctx.K.monthly;
  const ids = Array.from(picks, p => p.f.id);
  assert.equal(new Set(ids).size, 10);
  assert.equal(ids.length, 10);
  assert(picks.every(p => p.why && p.f.type === "MOVIE" && !catalog.has(p.f.id)));
  return { ids, month, K: ctx.K, picks };
}
const mem = {}, jan = boot(mem);
const first = jan.ids[0];
const watched = { status: "watched", rating: 99 };
const user = (films, additions = []) => ({ "kinoman.v1": JSON.stringify({ v: 2, films, additions }) });
Object.assign(mem, user({ [first]: watched }));
assert.deepEqual(boot(mem).ids, jan.ids, "a rating must not reshuffle the current edition");
const next = feed => { feed.month = "2099-01"; feed.asOf = "2099-01-01"; };
const stale = boot(mem, feed => { next(feed); feed.films.length = 3; });
assert.equal(stale.month, jan.month);
assert.deepEqual(stale.ids, jan.ids);
const feb = boot(mem, next);
assert(!feb.ids.some(id => jan.ids.includes(id)), "no repeats, even with identical source charts");
assert.equal(feb.K.rating(feb.K.films[first]), 99);
const [a, b, c, d, e] = jan.ids;
const filtered = boot(user({ [a]: watched, [b]: { status: "drop" }, [c]: { status: "want" },
  [d]: { status: "watching" } }, [{ title: jan.K.films[e].t, year: jan.K.films[e].y }]));
assert(!filtered.ids.some(id => [a, b, c, d, e].includes(id)));
const personal = boot(user({ a: watched }), (feed, films) => {
  films.a = { id: "a", t: "Ulubiony film", lists: [], dir: ["Test director"], g: ["Test genre"] };
  const f = feed.films.find(f => !films[f.id] && !jan.ids.includes(f.id));
  f.dir = ["Test director"]; f.g = ["Test genre"];
});
assert(personal.picks.some(p => p.why.includes("Ulubiony film") && p.why.includes("Test director")));
console.log("Monthly OK: ten unique films, stable edition, error fallback, rollover, retained rating, exclusions, personal match");
