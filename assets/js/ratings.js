/* KINOMAN ratings: "seen" marking, 1–100 scale widget, quick modes, calibration duels and statistics. No dependencies. */
(function () {
  "use strict";
  const { $, $$, esc } = K;
  const R = (K.R = {});
  const PRESETS = [[10, "Strata czasu"], [30, "Słaby"], [50, "Przeciętny"], [65, "Dobry"], [78, "Bardzo dobry"], [90, "Wybitny"], [98, "Arcydzieło"]];

  /* ---------- small pieces ---------- */
  const num = (x) => (x === null || x === undefined ? "—" : String(x).replace(".", ","));
  R.num = num;
  R.badge = (r, cls = "") => { if (!r) return ""; const b = K.band(r); return `<span class="rbadge ${cls}" style="--bc:${b.c}" title="${esc(K.ratingLabel(r))}">${r}</span>`; };
  R.imdbDelta = (f) => { const r = K.rating(f), i = f.sc && f.sc.imdb; if (!r || !i) return null; return Math.round(r - i * 10); };
  /* nearest titles on your own scale: helps keep ratings consistent */
  R.neighbours = (f, r, n = 3) => K.list.filter((x) => x.id !== f.id && K.rating(x)).map((x) => ({ x, d: Math.abs(K.rating(x) - r) })).sort((a, b) => a.d - b.d || K.rating(b.x) - K.rating(a.x)).slice(0, n).map((o) => o.x);

  function ctxLine(f, r) {
    if (!r) return `Przesuń suwak, wpisz liczbę albo wybierz próg. Ocena automatycznie oznacza tytuł jako obejrzany.`;
    const parts = [];
    const all = K.list.filter((x) => x.id !== f.id).map(K.rating).filter(Boolean);
    if (all.length >= 3) { const p = Math.round((all.filter((x) => x < r).length + all.filter((x) => x === r).length / 2) / all.length * 100); parts.push(`wyżej niż ${p}% Twoich ocen`); }
    const i = f.sc && f.sc.imdb; if (i) { const d = Math.round(r - i * 10); parts.push(`IMDb ${num(i)} (≈${Math.round(i * 10)}/100): ${d === 0 ? "zgodnie z IMDb" : d > 0 ? `Ty o ${d} wyżej` : `Ty o ${-d} niżej`}`); }
    const nb = R.neighbours(f, r);
    if (nb.length) parts.push(`obok na Twojej skali: ${nb.map((x) => `${esc(x.t)} (${K.rating(x)})`).join(", ")}`);
    return parts.join(" · ") || K.band(r).n;
  }

  /* ---------- the rating widget (used in the film sheet and in quick modes) ---------- */
  R.widget = (f, opts = {}) => {
    const r = K.rating(f);
    const b = K.band(r);
    return `<div class="rw ${r ? "" : "unset"}" data-rw="${f.id}" style="--bc:${b ? b.c : "var(--paper-2)"}">
      <div class="rw-top"><span class="f" id="rwl-${f.id}">Moja ocena (1–100)</span>
        <output class="rw-num" aria-live="polite">${r || "—"}</output><span class="rw-band">${b ? esc(b.n) : "bez oceny"}</span></div>
      <input type="range" class="rw-range" min="1" max="100" step="1" value="${r || 50}" aria-labelledby="rwl-${f.id}" aria-valuetext="${esc(K.ratingLabel(r))}">
      <div class="rw-scale" aria-hidden="true"><span>1</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
      <div class="rw-row">
        <button type="button" class="btn sm" data-rstep="-5" aria-label="Minus 5">−5</button><button type="button" class="btn sm" data-rstep="-1" aria-label="Minus 1">−1</button>
        <label class="sr-only" for="rwi-${f.id}">Ocena liczbowo</label><input id="rwi-${f.id}" class="rw-in" type="number" inputmode="numeric" min="1" max="100" step="1" value="${r || ""}" placeholder="—">
        <button type="button" class="btn sm" data-rstep="1" aria-label="Plus 1">+1</button><button type="button" class="btn sm" data-rstep="5" aria-label="Plus 5">+5</button>
        ${r && !opts.noClear ? `<button type="button" class="btn sm" data-rclear>Usuń ocenę</button>` : ""}
      </div>
      <div class="rw-presets" role="group" aria-label="Szybkie progi">${PRESETS.map(([v, n]) => `<button type="button" class="chip" data-rset="${v}" style="--bc:${K.band(v).c}" aria-pressed="${!!(b && b.n === n)}"><b>${v}</b> ${n}</button>`).join("")}</div>
      <p class="xs rw-ctx">${ctxLine(f, r)}</p>
    </div>`;
  };

  /* live preview while dragging, save on release / Enter; onSave(rating, statusChanged) */
  R.bind = (root, f, onSave) => {
    const w = $(`[data-rw="${f.id}"]`, root); if (!w) return;
    const range = $(".rw-range", w), num = $(".rw-in", w), out = $(".rw-num", w), band = $(".rw-band", w), ctx = $(".rw-ctx", w);
    const paint = (r) => {
      const b = K.band(r);
      w.classList.toggle("unset", !r); w.style.setProperty("--bc", b ? b.c : "var(--paper-2)");
      out.textContent = r || "—"; band.textContent = b ? b.n : "bez oceny"; range.setAttribute("aria-valuetext", K.ratingLabel(r));
      $$("[data-rset]", w).forEach((x) => x.setAttribute("aria-pressed", !!(b && K.band(+x.dataset.rset).n === b.n)));
    };
    const commit = (r) => {
      r = r == null ? null : K.clampRating(r);
      const wasSeen = K.seen(f);
      if (r && !wasSeen) K.markWatched(f.id, { rating: r }); else K.setU(f.id, { rating: r });
      paint(r); if (r) { range.value = r; num.value = r; } else num.value = "";
      ctx.innerHTML = ctxLine(f, r);
      onSave && onSave(r, !wasSeen && !!r);
    };
    range.addEventListener("input", () => { paint(+range.value); num.value = range.value; });
    range.addEventListener("change", () => commit(+range.value));
    /* tapping the track of an unset slider at its current value would not fire change */
    range.addEventListener("pointerup", () => { if (!K.rating(f)) setTimeout(() => !K.rating(f) && commit(+range.value), 0); });
    num.addEventListener("change", () => { const v = K.clampRating(num.value); if (v) commit(v); else { num.value = K.rating(f) || ""; } });
    num.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); num.dispatchEvent(new Event("change")); } });
    w.addEventListener("click", (e) => {
      const t = e.target.closest("button"); if (!t) return;
      e.stopPropagation();
      if (t.dataset.rstep) commit(Math.max(1, Math.min(100, (K.rating(f) || 50) + +t.dataset.rstep)));
      if (t.dataset.rset) commit(+t.dataset.rset);
      if (t.hasAttribute("data-rclear")) { commit(null); K.toast("Usunięto ocenę", { label: "Cofnij", run: () => { K.undo(); onSave && onSave(K.rating(f), true); } }); }
    });
  };

  /* type digits anywhere (outside inputs) to rate the open title: "8","5" → 85, "1","0","0" → 100 */
  R.digitKeys = (f, getRoot, onSave) => {
    let buf = "", tm = null;
    const h = (e) => {
      if (!getRoot() || !getRoot().isConnected || (getRoot().tagName === "DIALOG" && !getRoot().open)) { document.removeEventListener("keydown", h); return; }
      if (/input|textarea|select/i.test(document.activeElement.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        buf += e.key; clearTimeout(tm);
        const v = +buf;
        const flush = () => { const r = K.clampRating(+buf); buf = ""; if (r) { const was = K.seen(f); if (!was) K.markWatched(f.id, { rating: r }); else K.setU(f.id, { rating: r }); K.toast(`Ocena: ${K.ratingLabel(r)}`); onSave && onSave(r, !was); } };
        if (buf.length === 3 || (buf.length === 2 && v > 10)) flush(); else tm = setTimeout(flush, 900);
        e.preventDefault();
      }
    };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  };

  /* ---------- queues for the quick modes ---------- */
  R.toRate = () => K.list.filter((f) => K.seen(f) && !K.rating(f)).sort((a, b) => String(K.u(b.id).watchedAt || "").localeCompare(String(K.u(a.id).watchedAt || "")) || (b.sc?.votes || 0) - (a.sc?.votes || 0));
  R.toAsk = () => { const asked = new Set(K.state.asked || []); return K.list.filter((f) => !K.seen(f) && K.status(f) !== "watching" && !asked.has(f.id)).sort((a, b) => (b.sc?.votes || 0) - (a.sc?.votes || 0)); };
  R.duelPair = () => {
    const rated = K.list.filter((f) => K.rating(f));
    if (rated.length < 2) return null;
    const done = new Set((K.state.duels || []).map((d) => [d.w, d.l].sort().join("|")));
    const pairs = [];
    rated.forEach((a, i) => rated.slice(i + 1).forEach((b) => { const d = Math.abs(K.rating(a) - K.rating(b)); if (d <= 8 && !done.has([a.id, b.id].sort().join("|"))) pairs.push([a, b, d]); }));
    if (!pairs.length) return null;
    pairs.sort((x, y) => x[2] - y[2]);
    const top = pairs.slice(0, Math.max(5, Math.ceil(pairs.length / 4)));
    const p = top[Math.floor(Math.random() * top.length)];
    return Math.random() < 0.5 ? [p[0], p[1]] : [p[1], p[0]];
  };
  /* winner must end up strictly above the loser: the smallest change that makes the order true */
  R.resolveDuel = (w, l) => {
    const rw = K.rating(w), rl = K.rating(l);
    K.state.duels = (K.state.duels || []).concat({ t: Date.now(), w: w.id, l: l.id }).slice(-500);
    if (rw > rl) { K.save(); return null; }
    const before = [[w.id, JSON.parse(JSON.stringify(K.u(w.id)))], [l.id, JSON.parse(JSON.stringify(K.u(l.id)))]];
    if (rl < 100) { K.setU(w.id, { rating: rl + 1 }, { noUndo: true }); } else { K.setU(l.id, { rating: rw - 1 }, { noUndo: true }); }
    R._duelUndo = before;
    return rl < 100 ? `${w.t}: ${rw} → ${rl + 1}` : `${l.t}: ${rl} → ${rw - 1}`;
  };
  R.undoDuel = () => { (R._duelUndo || []).forEach(([id, u]) => (K.state.films[id] = Object.assign({}, u, { ts: Date.now() }))); R._duelUndo = null; K.state.duels.pop(); K.save(); };

  /* ---------- quick modes ---------- */
  function poster(f, prof = "s332") { return f.p ? `<img class="qm-poster" src="${K.poster(f, prof)}" alt="Plakat: ${esc(f.t)}">` : `<div class="qm-poster noimg">${esc(f.t)}</div>`; }
  function meta(f) { return `${f.o && f.o !== f.t ? esc(f.o) + " · " : ""}${f.y || ""}${f.type === "SHOW" ? " · serial" : ""}${f.rt ? " · " + K.fmtRuntime(f.rt) : ""}${(f.dir || []).length ? " · reż. " + esc(f.dir.slice(0, 2).join(", ")) : ""}`; }

  function modeRate(box) {
    const Q = R.toRate();
    let i = 0, done = 0;
    const draw = () => {
      const f = Q[i];
      if (!f) { box.innerHTML = `<div class="card pad stack qm-end"><h2>Gotowe</h2><p>${done ? `Oceniono ${done} ${done === 1 ? "tytuł" : "tytuły/ów"}.` : "Wszystkie obejrzane tytuły mają już ocenę."}</p><div class="row"><a class="btn y" href="#/oceny">Moje oceny →</a><a class="btn" href="#/oceny?tryb=widzialem">Co jeszcze widziałem?</a></div></div>`; return; }
      box.innerHTML = `<div class="qm card"><div class="qm-l">${poster(f)}</div><div class="qm-r stack">
        <p class="mono xs">${i + 1} z ${Q.length} · do oceny</p><div class="qm-prog"><i style="width:${(i / Q.length) * 100}%"></i></div>
        <h2 style="text-transform:none">${esc(f.t)}</h2><p class="mono small" style="margin:0">${meta(f)}</p>
        ${R.widget(f, { noClear: true })}
        <div class="row"><button class="btn" data-qskip>Pomiń →</button><button class="btn sm" data-qnot>Jednak nie widziałem</button><button class="btn sm" data-film="${f.id}">Karta filmu</button></div>
        <p class="xs muted">Klawiatura: wpisz liczbę (np. 7 i 4 = 74) · → pomiń · Esc wyjdź</p></div></div>`;
      R.bind(box, f, (r) => { if (r) { done++; setTimeout(() => { i++; draw(); }, 350); } });
    };
    box.onclick = (e) => {
      const t = e.target.closest("button"); if (!t) return;
      const f = Q[i];
      if (t.hasAttribute("data-qskip")) { i++; draw(); }
      if (t.hasAttribute("data-qnot")) { K.unmarkWatched(f.id); K.toast(`„${f.t}” nie jest już obejrzany`, { label: "Cofnij", run: () => K.undo() }); Q.splice(i, 1); draw(); }
    };
    keys(box, (e) => {
      const f = Q[i]; if (!f) return;
      if (/^[0-9]$/.test(e.key)) return digit(e, (r) => { K.setU(f.id, { rating: r }); done++; K.toast(`„${f.t}”: ${K.ratingLabel(r)}`); i++; draw(); });
      if (e.key === "ArrowRight") { i++; draw(); }
    });
    draw();
  }

  function modeSeen(box) {
    const Q = R.toAsk();
    let i = 0, yes = 0;
    const ask = (id) => { K.state.asked = [...new Set([...(K.state.asked || []), id])]; };
    const draw = (rateNow) => {
      const f = Q[i];
      if (!f) { box.innerHTML = `<div class="card pad stack qm-end"><h2>Koniec listy</h2><p>Oznaczono ${yes} obejrzanych.</p><div class="row"><a class="btn y" href="#/oceny">Moje oceny →</a>${R.toRate().length ? `<a class="btn p" href="#/oceny?tryb=ocen">Oceń ${R.toRate().length} bez oceny</a>` : ""}</div></div>`; return; }
      box.innerHTML = `<div class="qm card"><div class="qm-l">${poster(f)}</div><div class="qm-r stack">
        <p class="mono xs">${i + 1} z ${Q.length} · od najpopularniejszych · oznaczone: ${yes}</p><div class="qm-prog"><i style="width:${(i / Q.length) * 100}%"></i></div>
        <h2 style="text-transform:none">${esc(f.t)}</h2><p class="mono small" style="margin:0">${meta(f)}</p>
        <p class="small" style="margin:0">${esc((f.d || "").slice(0, 220))}${(f.d || "").length > 220 ? "…" : ""}</p>
        ${rateNow ? R.widget(f, { noClear: true }) + `<div class="row"><button class="btn y" data-qnext>Dalej →</button><span class="xs muted">Ocena jest opcjonalna, możesz ją dodać później.</span></div>`
        : `<div class="row qm-ans"><button class="btn g" data-qyes>Widziałem <kbd>W</kbd></button><button class="btn" data-qno>Nie widziałem <kbd>N</kbd></button><button class="btn y" data-qwant>Chcę obejrzeć <kbd>C</kbd></button><button class="btn sm" data-qback ${i ? "" : "disabled"}>← Wstecz</button></div>`}
        <p class="xs muted">Odpowiedzi „nie widziałem” są zapamiętywane, więc te tytuły nie wrócą w tym trybie. Pytania możesz zresetować w zakładce Oceny.</p></div></div>`;
      if (rateNow) R.bind(box, f, (r) => r && setTimeout(() => { i++; draw(); }, 350));
    };
    const act = (k) => {
      const f = Q[i]; if (!f) return;
      if (k === "yes") { K.markWatched(f.id, { date: null }); K.setU(f.id, { noDate: 1 }, { noUndo: true }); ask(f.id); yes++; draw(true); return; }
      if (k === "no") { ask(f.id); K.save(); i++; draw(); }
      if (k === "want") { K.setU(f.id, { status: "want" }); ask(f.id); i++; draw(); }
      if (k === "next") { i++; draw(); }
      if (k === "back" && i > 0) { i--; const p = Q[i]; K.state.asked = (K.state.asked || []).filter((x) => x !== p.id); K.save(); draw(); }
    };
    box.onclick = (e) => { const t = e.target.closest("button"); if (!t) return; ["yes", "no", "want", "next", "back"].forEach((k) => t.hasAttribute("data-q" + k) && act(k)); };
    keys(box, (e) => {
      const f = Q[i]; if (!f) return;
      const rating = !!$(".rw", box);
      if (rating && /^[0-9]$/.test(e.key)) return digit(e, (r) => { K.setU(f.id, { rating: r }); K.toast(`„${f.t}”: ${K.ratingLabel(r)}`); i++; draw(); });
      if (rating && (e.key === "Enter" || e.key === "ArrowRight")) return act("next");
      if (rating) return;
      const k = e.key.toLowerCase();
      if (k === "w" || k === "t") act("yes"); else if (k === "n") act("no"); else if (k === "c") act("want"); else if (k === "backspace" || e.key === "ArrowLeft") act("back");
    });
    draw();
  }

  function modeDuel(box) {
    let n = 0, changed = 0;
    const draw = () => {
      const p = R.duelPair();
      if (!p) { box.innerHTML = `<div class="card pad stack qm-end"><h2>Brak par do porównania</h2><p>${n ? `Porównano ${n} par, poprawiono ${changed} ocen.` : ""} Kalibracja potrzebuje co najmniej dwóch ocenionych tytułów, które różnią się o maks. 8 pkt i nie były jeszcze porównywane.</p><a class="btn y" href="#/oceny">Moje oceny →</a></div>`; return; }
      const [a, b] = p;
      const side = (f, k) => `<button class="duel-s card" data-dwin="${k}">${poster(f, "s332")}<span class="duel-t">${esc(f.t)}</span><span class="mono xs">${f.y || ""} · Twoja ocena ${K.rating(f)}</span><kbd>${k === "a" ? "←" : "→"}</kbd></button>`;
      box.innerHTML = `<div class="stack"><p class="small">Który podobał Ci się bardziej? Jeśli wybierzesz tytuł z niższą lub równą oceną, portal podniesie go o najmniejszą możliwą liczbę punktów ponad drugi. Porównane: ${n} · poprawione: ${changed}</p>
        <div class="duel">${side(a, "a")}<div class="duel-vs">VS</div>${side(b, "b")}</div>
        <div class="row" style="justify-content:center"><button class="btn" data-dtie>Remis / nie wiem <kbd>↓</kbd></button><a class="btn sm" href="#/oceny">Zakończ</a></div></div>`;
      box.onclick = (e) => {
        const t = e.target.closest("button"); if (!t) return;
        if (t.dataset.dwin) pick(t.dataset.dwin === "a" ? [a, b] : [b, a]);
        if (t.hasAttribute("data-dtie")) { K.state.duels = (K.state.duels || []).concat({ t: Date.now(), w: a.id, l: b.id, tie: 1 }); K.save(); n++; draw(); }
      };
      keys(box, (e) => { if (e.key === "ArrowLeft") pick([a, b]); else if (e.key === "ArrowRight") pick([b, a]); else if (e.key === "ArrowDown") box.querySelector("[data-dtie]").click(); });
    };
    const pick = ([w, l]) => { const msg = R.resolveDuel(w, l); n++; if (msg) { changed++; K.toast(`Poprawiono: ${msg}`, { label: "Cofnij", run: () => { R.undoDuel(); changed--; draw(); } }); } draw(); };
    draw();
  }

  /* keyboard handler bound to the lifetime of a mode container */
  let keyH = null;
  function keys(box, fn) {
    if (keyH) document.removeEventListener("keydown", keyH);
    keyH = (e) => {
      if (!box.isConnected) { document.removeEventListener("keydown", keyH); keyH = null; return; }
      if ($("#sheet") && $("#sheet").open) return;
      if (e.key === "Escape") { location.hash = "#/oceny"; return; }
      if (/input|textarea|select/i.test(document.activeElement.tagName) && !(document.activeElement.type === "range" && /^[0-9]$/.test(e.key))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      fn(e);
    };
    document.addEventListener("keydown", keyH);
  }
  let dbuf = "", dtm = null;
  function digit(e, done) {
    e.preventDefault(); dbuf += e.key; clearTimeout(dtm);
    const flush = () => { const r = K.clampRating(+dbuf); dbuf = ""; if (r) done(r); };
    if (dbuf.length === 3 || (dbuf.length === 2 && +dbuf > 10)) flush(); else dtm = setTimeout(flush, 900);
  }

  /* ---------- statistics ---------- */
  function avgBy(films, keysOf, min = 2) {
    const m = {};
    films.forEach((f) => keysOf(f).forEach((k) => (m[k] ||= []).push(K.rating(f))));
    return Object.entries(m).filter(([, a]) => a.length >= min).map(([k, a]) => ({ k, n: a.length, avg: +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(1) })).sort((a, b) => b.avg - a.avg || b.n - a.n);
  }
  R.stats = () => {
    const seen = K.list.filter(K.seen);
    const rated = seen.filter((f) => K.rating(f));
    const st = K.ratingStats(rated.map(K.rating));
    const hist = Array.from({ length: 10 }, (_, i) => rated.filter((f) => Math.min(9, Math.floor((K.rating(f) - 1) / 10)) === i).length);
    const withImdb = rated.filter((f) => f.sc && f.sc.imdb);
    const dImdb = withImdb.length ? +(withImdb.reduce((s, f) => s + (K.rating(f) - f.sc.imdb * 10), 0) / withImdb.length).toFixed(1) : null;
    const views = seen.reduce((s, f) => s + K.viewCount(f), 0);
    const minutes = seen.reduce((s, f) => s + (f.rt || 0) * (f.type === "MOVIE" ? K.viewCount(f) : 1), 0);
    const year = String(new Date().getFullYear());
    const thisYear = seen.filter((f) => K.views(f).some((v) => v.d && v.d.startsWith(year)));
    return { seen, rated, st, hist, withImdb, dImdb, views, minutes, thisYear,
      genre: avgBy(rated, (f) => f.g || []), decade: avgBy(rated, (f) => (f.y ? [Math.floor(f.y / 10) * 10 + "s"] : [])), dir: avgBy(rated, (f) => f.dir || []), country: avgBy(rated, (f) => (f.c || []).map(K.country)) };
  };

  /* ---------- the "Oceny" view ---------- */
  const tbl = { sort: "rating", dir: -1, q: "", band: "", only: "" };
  R.view = (main, params) => {
    const mode = params.get("tryb");
    if (mode) {
      const title = { ocen: "Szybkie ocenianie", widzialem: "Widziałem?", kalibracja: "Kalibracja ocen" }[mode] || "Oceny";
      main.innerHTML = `<div class="wrap"><section><div class="sec-head"><h1>${title}</h1><a class="btn sm" href="#/oceny">← Moje oceny</a></div><div id="qm"></div></section></div>`;
      const box = $("#qm", main);
      ({ ocen: modeRate, widzialem: modeSeen, kalibracja: modeDuel }[mode] || modeRate)(box);
      return;
    }
    const S = R.stats();
    const maxH = Math.max(1, ...S.hist);
    const toRate = R.toRate().length, toAsk = R.toAsk().length, pair = R.duelPair();
    const list = (arr, n = 8) => arr.length ? `<div class="avglist">${arr.slice(0, n).map((e) => `<div class="br"><span>${esc(e.k)}</span><i style="width:${e.avg}%;--c:${K.band(Math.round(e.avg)).c}"></i><span class="mono">${num(e.avg)} <small class="muted">×${e.n}</small></span></div>`).join("")}</div>` : `<p class="small muted">Potrzeba co najmniej dwóch ocenionych tytułów w jednej grupie.</p>`;
    const surprises = S.withImdb.map((f) => ({ f, d: K.rating(f) - f.sc.imdb * 10 })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 6);
    main.innerHTML = `<div class="wrap"><section>
      <div class="sec-head"><h1>Moje oceny</h1><p class="small">Skala 1–100. Ocena oznacza tytuł jako obejrzany. Wszystko zapisuje się w tej przeglądarce, a z włączoną synchronizacją także w Twoim repozytorium GitHub.</p></div>
      <div class="kpis" role="list" style="margin-bottom:22px">
        <div class="kpi" role="listitem"><b>${S.seen.length}</b><span>obejrzane</span></div>
        <div class="kpi" role="listitem"><b>${S.rated.length}</b><span>ocenione</span></div>
        <div class="kpi" role="listitem"><b>${num(S.st.mean)}</b><span>średnia</span></div>
        <div class="kpi" role="listitem"><b>${num(S.st.median)}</b><span>mediana</span></div>
        <div class="kpi" role="listitem"><b>${Math.round(S.minutes / 60)}</b><span>godzin</span></div>
        <div class="kpi" role="listitem"><b>${S.thisYear.length}</b><span>w ${new Date().getFullYear()}</span></div>
      </div>
      <div class="grid g-3 modes">
        <a class="card pad mode" href="#/oceny?tryb=widzialem" style="background:var(--green);color:#121212"><h3>Widziałem?</h3><p class="small">Przejdź przez ${toAsk} tytułów od najpopularniejszych i jednym klawiszem zaznacz, co już znasz.</p><span class="btn sm">Start →</span></a>
        <a class="card pad mode" href="#/oceny?tryb=ocen" style="background:var(--yellow);color:#121212"><h3>Szybkie ocenianie</h3><p class="small">${toRate ? `${toRate} obejrzanych czeka na ocenę. Wpisz liczbę i od razu przejdź dalej.` : "Wszystkie obejrzane mają ocenę."}</p><span class="btn sm">${toRate ? "Oceniaj →" : "Gotowe ✓"}</span></a>
        <a class="card pad mode" href="#/oceny?tryb=kalibracja" style="background:var(--lilac);color:#121212"><h3>Kalibracja</h3><p class="small">Porównuj pary o zbliżonych ocenach. Wybór lepszego tytułu porządkuje skalę bez zgadywania liczb.</p><span class="btn sm">${pair ? "Porównuj →" : "Brak par"}</span></a>
      </div>
    </section>
    <section><div class="grid g-2">
      <div class="card pad stack"><h3>Rozkład ocen</h3>
        ${S.rated.length ? `<div class="hist" role="img" aria-label="Histogram ocen w przedziałach co 10 punktów">${S.hist.map((n, i) => `<div class="hb" title="${i * 10 + 1}–${i * 10 + 10}: ${n}"><span class="mono xs">${n || ""}</span><i style="height:${(n / maxH) * 100}%;--c:${K.band(i * 10 + 5).c}"></i><span class="mono xs">${i * 10 + 1}</span></div>`).join("")}</div>
        <p class="xs mono muted">n = ${S.st.n} · min ${S.st.min} · max ${S.st.max} · odchylenie ${num(S.st.sd)}${S.st.sd !== null && S.st.sd < 8 && S.st.n >= 8 ? " · oceny są mocno skupione; spróbuj kalibracji, żeby lepiej rozróżniać tytuły" : ""}</p>
        <div class="row" style="gap:6px">${K.BANDS.slice().reverse().map((b) => { const n = S.rated.filter((f) => K.band(K.rating(f)) === b).length; return `<button class="chip" data-band="${b.min}" style="--bc:${b.c}" aria-pressed="${tbl.band === String(b.min)}"><i class="dot" style="background:${b.c}"></i>${b.min}–${b.max} ${b.n} <span class="muted">${n}</span></button>`; }).join("")}</div>`
        : `<p class="muted">Brak ocen. Zacznij od trybu „Widziałem?” albo otwórz dowolny film.</p>`}</div>
      <div class="card pad stack"><h3>Ty a IMDb</h3>
        ${S.dImdb !== null ? `<p>Średnio oceniasz <b>${S.dImdb > 0 ? `o ${num(S.dImdb)} pkt wyżej` : S.dImdb < 0 ? `o ${num(-S.dImdb)} pkt niżej` : "tak samo"}</b> niż IMDb (ocena IMDb × 10), na podstawie ${S.withImdb.length} tytułów.</p>
        <table class="table"><thead><tr><th>Największe różnice</th><th>Ty</th><th>IMDb</th><th>Δ</th></tr></thead><tbody>${surprises.map(({ f, d }) => `<tr><td><button class="tag" data-film="${f.id}" style="cursor:pointer;text-transform:none">${esc(f.t)}</button></td><td>${R.badge(K.rating(f))}</td><td class="mono">${f.sc.imdb}</td><td class="mono"><b>${d > 0 ? "+" : ""}${Math.round(d)}</b></td></tr>`).join("")}</tbody></table>`
        : `<p class="muted small">Pojawi się po ocenieniu tytułów, które mają ocenę IMDb.</p>`}</div>
    </div></section>
    <section><div class="sec-head"><h2>Średnie w grupach</h2><p class="small muted">Tylko grupy z co najmniej dwoma ocenionymi tytułami.</p></div>
      <div class="grid g-2">
        <div class="card pad stack"><h3>Gatunki</h3>${list(S.genre)}</div>
        <div class="card pad stack"><h3>Reżyserzy</h3>${list(S.dir)}</div>
        <div class="card pad stack"><h3>Dekady</h3>${list(S.decade.slice().sort((a, b) => a.k.localeCompare(b.k)), 12)}</div>
        <div class="card pad stack"><h3>Kraje produkcji</h3>${list(S.country)}</div>
      </div></section>
    <section><div class="sec-head"><h2>Wszystkie obejrzane</h2><div class="row" style="gap:8px"><button class="btn sm g" data-csv>Eksport CSV</button><button class="btn sm" data-resetask ${(K.state.asked || []).length ? "" : "disabled"}>Resetuj pytania „Widziałem?” (${(K.state.asked || []).length})</button></div></div>
      <div class="card toolbar"><div class="row" style="gap:8px">
        <label class="sr-only" for="rq">Szukaj w obejrzanych</label><input id="rq" type="search" placeholder="Szukaj w obejrzanych…" value="${esc(tbl.q)}" style="max-width:320px">
        <div class="seg" role="group" aria-label="Pokaż">${[["", "Wszystkie"], ["rated", "Ocenione"], ["unrated", "Bez oceny"], ["rewatch", "Oglądane wielokrotnie"]].map(([v, l]) => `<button data-only="${v}" aria-pressed="${tbl.only === v}">${l}</button>`).join("")}</div>
        ${tbl.band ? `<button class="chip" data-band="" aria-pressed="true">Próg: ${esc(K.band(+tbl.band).n)} ✕</button>` : ""}
      </div></div>
      <div id="rtable"></div></section>
    <section><div class="sec-head"><h2>Obejrzane spoza portalu</h2><p class="small muted">Tytułu nie ma w portalu? Dodaj go tutaj. Nocna aktualizacja (po synchronizacji z GitHubem) spróbuje dopasować go w JustWatch i uwzględni ocenę w rekomendacjach.</p></div>
      <form class="card pad addform" data-addform>
        <div><label class="f" for="adt">Tytuł</label><input id="adt" type="text" name="title" required placeholder="np. Drive"></div>
        <div><label class="f" for="ady">Rok</label><input id="ady" name="year" type="number" min="1890" max="2100" placeholder="2011"></div>
        <div><label class="f" for="adr">Ocena 1–100</label><input id="adr" name="rating" type="number" min="1" max="100" placeholder="opcjonalnie"></div>
        <div><label class="f" for="add">Data obejrzenia</label><input id="add" name="date" type="date"></div>
        <div style="align-self:end"><button class="btn y" type="submit">Dodaj</button></div>
      </form>
      ${(K.state.additions || []).length ? `<div class="card scroll-x" style="margin-top:12px"><table class="table"><thead><tr><th>Tytuł</th><th>Rok</th><th>Ocena</th><th>Data</th><th>Źródło</th><th></th></tr></thead><tbody>${K.state.additions.map((a, i) => `<tr><td>${esc(a.title)}</td><td class="mono">${esc(a.year || "")}</td><td><input class="tin" type="number" min="1" max="100" value="${esc(a.rating || "")}" data-addr="${i}" aria-label="Ocena: ${esc(a.title)}"></td><td class="mono">${esc(a.watchedAt || "—")}</td><td class="xs">${esc(a.source || "portal")}</td><td><button class="btn sm" data-adddel="${i}" aria-label="Usuń ${esc(a.title)}">Usuń</button></td></tr>`).join("")}</tbody></table></div>` : ""}
    </section></div>`;
    renderTable(main);
    $("#rq", main).addEventListener("input", (e) => { tbl.q = e.target.value; renderTable(main); });
    $("[data-addform]", main).addEventListener("submit", (e) => {
      e.preventDefault(); const fd = new FormData(e.target); const title = String(fd.get("title") || "").trim(); if (!title) return;
      const year = +fd.get("year") || null, rating = K.clampRating(fd.get("rating")), watchedAt = fd.get("date") || null;
      const hit = K.list.find((f) => [f.t, f.o].some((t) => K.norm(t) === K.norm(title)) && (!year || !f.y || Math.abs(f.y - year) <= 1));
      if (hit) { K.markWatched(hit.id, { date: watchedAt || undefined, rating: rating || undefined }); K.toast(`„${hit.t}” jest w portalu — oznaczono jako obejrzany`); }
      else { K.state.additions = (K.state.additions || []).filter((a) => !(K.norm(a.title) === K.norm(title) && (a.year || null) === year)).concat({ title, year, rating, watchedAt, source: "portal", ts: Date.now() }); K.save(); K.toast("Dodano do kolejki dopasowania"); }
      K.rerender();
    });
    main.addEventListener("change", (e) => {
      const t = e.target;
      if (t.dataset.addr !== undefined) { const a = K.state.additions[+t.dataset.addr]; if (a) { a.rating = K.clampRating(t.value); a.ts = Date.now(); K.save(); } }
      if (t.dataset.trate) { const f = K.films[t.dataset.trate]; const r = K.clampRating(t.value); K.setU(f.id, { rating: r }); t.value = r || ""; K.toast(r ? `„${f.t}”: ${K.ratingLabel(r)}` : "Usunięto ocenę", { label: "Cofnij", run: () => { K.undo(); renderTable(main); } }); renderTable(main); }
      if (t.dataset.tdate) { K.setU(t.dataset.tdate, { watchedAt: t.value || null, noDate: t.value ? null : 1 }); }
    });
    main.onclick = (e) => {
      const t = e.target.closest("button,th[data-sort]"); if (!t) return;
      if (t.dataset.sort) { tbl.dir = tbl.sort === t.dataset.sort ? -tbl.dir : t.dataset.sort === "t" ? 1 : -1; tbl.sort = t.dataset.sort; renderTable(main); }
      if (t.dataset.only !== undefined) { tbl.only = t.dataset.only; $$("[data-only]", main).forEach((b) => b.setAttribute("aria-pressed", b === t)); renderTable(main); }
      if (t.dataset.band !== undefined) { tbl.band = tbl.band === t.dataset.band ? "" : t.dataset.band; K.rerender(); setTimeout(() => $("#rtable") && $("#rtable").scrollIntoView({ block: "start" }), 0); }
      if (t.hasAttribute("data-csv")) exportCSV();
      if (t.hasAttribute("data-resetask")) { K.state.asked = []; K.save(); K.toast("Tryb „Widziałem?” zacznie od początku"); K.rerender(); }
      if (t.dataset.adddel !== undefined) { const a = K.state.additions.splice(+t.dataset.adddel, 1)[0]; K.save(); K.toast(`Usunięto „${a.title}”`, { label: "Cofnij", run: () => { K.state.additions.splice(+t.dataset.adddel, 0, a); K.save(); K.rerender(); } }); K.rerender(); }
      if (t.dataset.tun) { const f = K.films[t.dataset.tun]; K.unmarkWatched(f.id); K.toast(`„${f.t}” nie jest już obejrzany`, { label: "Cofnij", run: () => { K.undo(); K.rerender(); } }); K.rerender(); }
    };
  };
  function rows() {
    let L = K.list.filter(K.seen);
    const q = K.norm(tbl.q);
    if (q) L = L.filter((f) => K.norm([f.t, f.o, (f.dir || []).join(" "), f.y].join(" ")).includes(q));
    if (tbl.only === "rated") L = L.filter((f) => K.rating(f)); if (tbl.only === "unrated") L = L.filter((f) => !K.rating(f)); if (tbl.only === "rewatch") L = L.filter((f) => K.viewCount(f) > 1);
    if (tbl.band) { const b = K.band(+tbl.band); L = L.filter((f) => K.band(K.rating(f)) === b); }
    const v = { rating: (f) => K.rating(f) || 0, t: (f) => f.t, y: (f) => f.y || 0, d: (f) => K.u(f.id).watchedAt || "", n: (f) => K.viewCount(f), imdb: (f) => (K.rating(f) && f.sc && f.sc.imdb ? K.rating(f) - f.sc.imdb * 10 : -999) }[tbl.sort];
    return L.sort((a, b) => { const x = v(a), y = v(b); return (typeof x === "string" ? x.localeCompare(y, "pl") : x - y) * tbl.dir || a.t.localeCompare(b.t, "pl"); });
  }
  function renderTable(main) {
    const box = $("#rtable", main); if (!box) return;
    const L = rows();
    const th = (k, l) => `<th data-sort="${k}" aria-sort="${tbl.sort === k ? (tbl.dir > 0 ? "ascending" : "descending") : "none"}" tabindex="0" style="cursor:pointer">${l}${tbl.sort === k ? (tbl.dir > 0 ? " ▲" : " ▼") : ""}</th>`;
    box.innerHTML = L.length ? `<p class="mono xs" style="margin:12px 0">${L.length} pozycji · kliknij nagłówek, aby sortować · ocenę i datę można zmieniać w tabeli</p><div class="card scroll-x"><table class="table rtab"><thead><tr><th>#</th>${th("t", "Tytuł")}${th("y", "Rok")}${th("rating", "Ocena")}${th("imdb", "Δ IMDb")}${th("d", "Obejrzany")}${th("n", "Seanse")}<th></th></tr></thead><tbody>${L.map((f, i) => {
      const r = K.rating(f), u = K.u(f.id), d = R.imdbDelta(f);
      return `<tr><td class="mono xs">${i + 1}</td><td><button class="tag" data-film="${f.id}" style="cursor:pointer;text-transform:none;text-align:left">${esc(f.t)}</button>${f.type === "SHOW" ? ' <span class="xs muted">serial</span>' : ""}</td><td class="mono">${f.y || ""}</td>
        <td><span class="row" style="gap:6px;flex-wrap:nowrap">${R.badge(r) || '<span class="tag o">brak</span>'}<input class="tin" type="number" min="1" max="100" value="${r || ""}" data-trate="${f.id}" aria-label="Ocena: ${esc(f.t)}"></span></td>
        <td class="mono">${d === null ? "—" : (d > 0 ? "+" : "") + d}</td><td><input class="tin d" type="date" value="${esc(u.watchedAt || "")}" data-tdate="${f.id}" aria-label="Data obejrzenia: ${esc(f.t)}"></td><td class="mono">${K.viewCount(f)}</td>
        <td><button class="btn sm" data-tun="${f.id}" title="Oznacz jako nieobejrzany">✕</button></td></tr>`;
    }).join("")}</tbody></table></div>` : `<div class="empty" style="margin-top:12px">Brak pozycji dla tych filtrów.</div>`;
    $$("th[data-sort]", box).forEach((h) => h.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); h.click(); } }));
  }
  function exportCSV() {
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = "tytul,tytul_oryginalny,rok,typ,ocena_1_100,prog,data_obejrzenia,liczba_seansow,imdb,imdb_id,notatka";
    const body = K.list.filter(K.seen).map((f) => { const u = K.u(f.id), r = K.rating(f); return [q(f.t), q(f.o), f.y || "", f.type, r || "", q(r ? K.band(r).n : ""), u.watchedAt || "", K.viewCount(f), f.sc?.imdb || "", f.imdb || "", q(u.note || "")].join(","); });
    const add = (K.state.additions || []).map((a) => [q(a.title), q(a.title), a.year || "", "", a.rating || "", q(a.rating ? K.band(a.rating).n : ""), a.watchedAt || "", 1, "", "", q("spoza portalu")].join(","));
    K.download(`kinoman-oceny-${K.todayISO()}.csv`, "\ufeff" + [head, ...body, ...add].join("\n"), "text/csv");
  }
})();
