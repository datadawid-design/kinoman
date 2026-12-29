/* KINOMAN quizzes — every question is generated from verified data in KINOMAN */
(function () {
  "use strict";
  const { $, $$, esc } = K;
  const L4 = ["A", "B", "C", "D", "E", "F"];
  const MODES = [
    { id: "kadr", ico: "▣", name: "Kadr", desc: "Rozpoznaj film po kadrze. Na wyższych poziomach kadr jest przybliżony, czarno-biały i rozmyty.", bg: "var(--yellow)" },
    { id: "plakat", ico: "▦", name: "Pikselowy plakat", desc: "Plakat wyostrza się z czasem. Im szybciej odpowiesz, tym więcej punktów.", bg: "var(--pink)" },
    { id: "paleta", ico: "◧", name: "Paleta", desc: "Zmierzona paleta kolorów z kadrów. Zgadnij, z którego to filmu.", bg: "var(--cyan)" },
    { id: "kolor", ico: "◉", name: "Dominujący kolor", desc: "Który kolor dominuje w kadrach tego filmu? Odpowiedź wynika z pomiaru kadrów.", bg: "var(--orange)" },
    { id: "rezyser", ico: "✎", name: "Reżyser", desc: "Kto wyreżyserował ten film albo serial?", bg: "var(--lilac)" },
    { id: "postac", ico: "☺", name: "Postać", desc: "W którym filmie ten aktor zagrał tę postać?", bg: "var(--green)" },
    { id: "rok", ico: "#", name: "Rok premiery", desc: "Wskaż rok premiery. Na wyższych poziomach odpowiedzi różnią się o rok lub dwa.", bg: "var(--yellow)" },
    { id: "opis", ico: "¶", name: "Opis bez tytułu", desc: "Polski opis z ukrytymi nazwami. Rozpoznaj tytuł.", bg: "var(--pink)" },
    { id: "chrono", ico: "↕", name: "Oś czasu", desc: "Ułóż filmy od najstarszego do najnowszego.", bg: "var(--cyan)" },
    { id: "imdb", ico: "★", name: "Wyżej / niżej", desc: "Który film ma wyższą ocenę na IMDb?", bg: "var(--orange)" },
    { id: "czas", ico: "◷", name: "Najdłuższy seans", desc: "Który z tych filmów trwa najdłużej?", bg: "var(--lilac)" },
    { id: "kraj", ico: "⚑", name: "Kraj produkcji", desc: "Z jakiego kraju (współ)produkcji jest ten film?", bg: "var(--green)" },
    { id: "mix", ico: "✦", name: "Maraton", desc: "Losowa mieszanka wszystkich trybów.", bg: "var(--ink)", fg: "var(--paper)" },
  ];
  const cfg = Object.assign({ mode: "kadr", level: 4, pool: "mine", count: 10 }, (K.state.quiz && K.state.quiz.cfg) || {});
  let run = null, timerId = null;

  const params = (L) => ({
    timer: L <= 2 ? 0 : Math.round(48 - L * 3.8),
    zoom: 1 + Math.max(0, L - 2) * 0.32,
    gray: L >= 6, blur: Math.max(0, (L - 7) * 1.6),
    yearSpread: Math.max(1, 12 - L),
    similar: L >= 4, original: L >= 8,
    pix: 6 + L * 3,
    mult: +(0.5 + L * 0.15).toFixed(2),
  });

  function pool() {
    const all = K.list;
    const P = { mine: all.filter((f) => ["want", "watched"].includes(K.status(f))), rec: all.filter((f) => K.status(f) === "rec"), watched: all.filter((f) => K.status(f) === "watched"), all };
    const p = P[cfg.pool] || all;
    return p.length >= 8 ? p : all;
  }
  const title = (f, L) => (params(L).original && f.o ? f.o : f.t);

  function distractors(f, cand, n, L, key = (x) => x.id) {
    const pr = params(L);
    let C = cand.filter((x) => key(x) !== key(f));
    if (pr.similar) {
      const g = new Set(f.g || []);
      const score = (x) => (x.g || []).filter((y) => g.has(y)).length * 2 + (f.y && x.y ? Math.max(0, 3 - Math.abs(f.y - x.y) / 5) : 0) + ((x.dir || []).some((d) => (f.dir || []).includes(d)) ? 3 : 0) + Math.random();
      C = C.map((x) => [x, score(x)]).sort((a, b) => b[1] - a[1]).slice(0, Math.max(n * 3, 8)).map((x) => x[0]);
    }
    const out = [], seen = new Set([key(f)]);
    for (const x of K.shuffle(C)) { if (out.length >= n) break; if (!seen.has(key(x))) { seen.add(key(x)); out.push(x); } }
    return out;
  }
  const opts = (correct, wrong) => K.shuffle([{ ...correct, ok: true }, ...wrong.map((w) => ({ ...w, ok: false }))]);

  /* ---------- generators ---------- */
  const G = {
    kadr(L, P) {
      const C = P.filter((f) => f.bd && f.bd.length);
      const f = K.pick(C); const i = Math.floor(Math.random() * f.bd.length); const pr = params(L);
      const ox = Math.round(Math.random() * 100), oy = Math.round(Math.random() * 100);
      return { f, q: "Z jakiego filmu jest ten kadr?", media: `<div class="qmedia"><img src="${K.img(f.bd[i], "s1440")}" alt="Kadr do rozpoznania" style="transform:scale(${pr.zoom});transform-origin:${ox}% ${oy}%;filter:${pr.gray ? "grayscale(1)" : ""} blur(${pr.blur}px)"></div>`,
        options: opts({ label: title(f, L) }, distractors(f, C, 3, L).map((x) => ({ label: title(x, L) }))), reveal: () => { const im = $(".qmedia img"); if (im) { im.style.transform = "none"; im.style.filter = "none"; } } };
    },
    plakat(L, P) {
      const C = P.filter((f) => f.p); const f = K.pick(C);
      return { f, q: "Co to za plakat?", media: `<div class="qmedia" style="aspect-ratio:auto;max-width:340px;margin-inline:auto;background:var(--paper-2)"><canvas id="pix" width="340" height="510" style="width:100%;display:block;image-rendering:pixelated"></canvas></div>`,
        options: opts({ label: title(f, L) }, distractors(f, C, 3, L).map((x) => ({ label: title(x, L) }))),
        mount: (q) => pixelate(K.poster(f, "s332"), q, L), reveal: () => { if (run && run.pixStop) run.pixStop(true); } };
    },
    paleta(L, P) {
      const C = P.filter((f) => f.pal); const f = K.pick(C);
      return { f, q: "Ta paleta została zmierzona z kadrów jednego z tych filmów. Którego?", media: `<div class="qpal">${f.pal.c.map((c) => `<i style="--c:${c[0]};--s:${c[1]}"></i>`).join("")}</div>`,
        options: opts({ label: title(f, L) }, distractors(f, C, 3, L).map((x) => ({ label: title(x, L) }))), explain: `Dominuje: ${f.pal.dom}.` };
    },
    kolor(L, P) {
      const C0 = P.filter((f) => f.pal && f.bd && f.bd.length); const rare = C0.filter((f) => f.pal.dom !== "brąz");
      const C = Math.random() < 0.75 && rare.length > 10 ? rare : C0; const f = K.pick(C);
      const names = ["czerwień", "bordo", "pomarańcz", "brąz", "żółć", "oliwka", "zieleń", "turkus", "błękit", "granat", "fiolet", "róż", "purpura", "beż", "czerń", "szarość", "biel"];
      const wrong = K.shuffle(names.filter((n) => n !== f.pal.dom && !(L < 5 && (f.pal.c.some((c) => c[2] === n))))).slice(0, 3);
      const sw = { "czerwień": "#d8312b", bordo: "#6e1420", "pomarańcz": "#ef8a2c", "brąz": "#6b4423", "żółć": "#f1cc2e", oliwka: "#6f6a22", zieleń: "#2f9a4c", turkus: "#2bb3b1", "błękit": "#4d8de0", granat: "#1d2b5c", fiolet: "#6a43c4", "róż": "#ea6aa3", purpura: "#5e1f52", "beż": "#d9c39a", "czerń": "#111", "szarość": "#8a8a8a", biel: "#f4f4f4" };
      return { f, q: `Jaki kolor dominuje w kadrach filmu „${title(f, L)}”${L >= 6 ? " (pomijając czerń, szarość i biel)" : ""}?`, media: L <= 3 ? `<div class="qmedia"><img src="${K.backdrop(f, 0, "s640")}" alt="" style="filter:blur(14px)"></div>` : "",
        options: opts({ label: f.pal.dom, html: `<span class="sw" style="max-width:40px"><i style="--c:${sw[f.pal.dom]};--s:1"></i></span>${f.pal.dom}` }, wrong.map((n) => ({ label: n, html: `<span class="sw" style="max-width:40px"><i style="--c:${sw[n]};--s:1"></i></span>${n}` }))),
        explain: `Pomiar kadrów: ${f.pal.c.map((c) => `${c[2]} ${Math.round(c[1] * 100)}%`).join(", ")}.`, after: `<div class="palbar" style="margin-top:10px">${f.pal.c.map((c) => `<i style="--c:${c[0]};--s:${c[1]}"></i>`).join("")}</div>` };
    },
    rezyser(L, P) {
      const C = P.filter((f) => f.dir && f.dir.length); const f = K.pick(C);
      const others = [...new Set(K.list.flatMap((x) => x.dir || []))].filter((d) => !f.dir.includes(d));
      let wrong;
      if (params(L).similar) { const g = new Set(f.g || []); wrong = K.shuffle(K.list.filter((x) => x.dir && !x.dir.some((d) => f.dir.includes(d)) && (x.g || []).some((y) => g.has(y))).map((x) => x.dir[0])); wrong = [...new Set(wrong)].slice(0, 3); }
      if (!wrong || wrong.length < 3) wrong = K.shuffle(others).slice(0, 3);
      return { f, q: `Kto wyreżyserował „${title(f, L)}” (${f.y})?`, media: L <= 5 && f.p ? `<div class="qmedia" style="aspect-ratio:auto;max-width:200px"><img src="${K.poster(f)}" alt=""></div>` : "",
        options: opts({ label: f.dir.join(", ") }, wrong.map((d) => ({ label: d }))) };
    },
    postac(L, P) {
      const C = P.filter((f) => (f.cast || []).some((c) => c.c && c.c.length > 2 && !/self|himself|herself|sam|siebie/i.test(c.c)));
      const f = K.pick(C); const c = K.pick(f.cast.filter((x) => x.c && x.c.length > 2 && !/self|himself|herself|sam|siebie/i.test(x.c)).slice(0, L <= 4 ? 2 : 8));
      return { f, q: `W którym tytule ${c.n} gra postać „${c.c}”?`, media: "",
        options: opts({ label: title(f, L) }, distractors(f, C.filter((x) => !(x.cast || []).some((y) => y.n === c.n)), 3, L).map((x) => ({ label: title(x, L) }))) };
    },
    rok(L, P) {
      const C = P.filter((f) => f.y); const f = K.pick(C); const s = params(L).yearSpread;
      const set = new Set([f.y]); while (set.size < 4) { const d = Math.round((Math.random() * 2 - 1) * s * 1.5) || 1; const y = f.y + d; if (y <= new Date().getFullYear() + 1 && y > 1895) set.add(y); }
      return { f, q: `W którym roku miał premierę tytuł „${title(f, L)}”?`, media: f.bd && f.bd.length ? `<div class="qmedia"><img src="${K.backdrop(f, 1, "s1440")}" alt=""></div>` : "",
        options: K.shuffle([...set]).map((y) => ({ label: String(y), ok: y === f.y })) };
    },
    opis(L, P) {
      const C = P.filter((f) => f.d && f.d.length > 80); const f = K.pick(C);
      let d = f.d; const hide = [f.t, f.o, ...(f.t.split(/[:.]/)), ...(f.cast || []).slice(0, 6).flatMap((c) => [c.c, ...(c.c || "").split(/\s+/)])].filter((x) => x && x.length > 3);
      hide.sort((a, b) => b.length - a.length).forEach((h) => { d = d.replace(new RegExp(h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "▇▇▇"); });
      if (L >= 7) d = d.split(/(?<=[.!?])\s/).slice(0, 1).join(" ");
      return { f, q: "Jaki tytuł ma ten opis?", media: `<blockquote class="card pad" style="margin:0 0 18px;font-size:1.08rem;background:var(--paper-2)">${esc(d)}</blockquote>`,
        options: opts({ label: title(f, L) }, distractors(f, C, 3, L).map((x) => ({ label: title(x, L) }))) };
    },
    chrono(L, P) {
      const C = P.filter((f) => f.y); let picks;
      for (let t = 0; t < 30; t++) { picks = K.shuffle(C).slice(0, L >= 7 ? 5 : 4); const ys = picks.map((x) => x.y); if (new Set(ys).size === ys.length && (L >= 6 || Math.max(...ys) - Math.min(...ys) > 15)) break; }
      return { type: "order", f: picks[0], films: picks, q: "Ułóż od najstarszego do najnowszego." };
    },
    imdb(L, P) {
      const C = P.filter((f) => f.sc && f.sc.imdb); let a, b;
      for (let t = 0; t < 40; t++) { [a, b] = K.shuffle(C).slice(0, 2); const d = Math.abs(a.sc.imdb - b.sc.imdb); if (d >= (L >= 7 ? 0.1 : L >= 4 ? 0.3 : 0.8) && d <= (L >= 7 ? 0.5 : 9)) break; }
      if (a.sc.imdb === b.sc.imdb) b = C.find((x) => x.sc.imdb !== a.sc.imdb);
      const hi = a.sc.imdb > b.sc.imdb ? a : b;
      return { f: hi, q: "Który tytuł ma wyższą ocenę na IMDb?", media: "", options: [a, b].map((x) => ({ label: title(x, L), ok: x === hi, img: K.poster(x, "s166") })), explain: `${a.t}: ${a.sc.imdb} · ${b.t}: ${b.sc.imdb} (IMDb, stan z dnia aktualizacji danych).` };
    },
    czas(L, P) {
      const C = P.filter((f) => f.rt && f.type === "MOVIE"); let picks;
      for (let t = 0; t < 40; t++) { picks = K.shuffle(C).slice(0, 4); const rs = picks.map((x) => x.rt).sort((x, y) => y - x); if (rs[0] - rs[1] >= (L >= 7 ? 2 : L >= 4 ? 8 : 20)) break; }
      const top = picks.reduce((m, x) => (x.rt > m.rt ? x : m));
      return { f: top, q: "Który z tych filmów trwa najdłużej?", media: "", options: picks.map((x) => ({ label: title(x, L), ok: x === top })), explain: picks.map((x) => `${x.t}: ${x.rt} min`).join(" · ") };
    },
    kraj(L, P) {
      const C = P.filter((f) => (f.c || []).length); const f = K.pick(C);
      const all = [...new Set(K.list.flatMap((x) => x.c || []))].filter((c) => !(f.c || []).includes(c));
      const right = K.pick(f.c);
      return { f, q: `Który kraj jest wśród krajów produkcji filmu „${title(f, L)}”?`, media: f.bd && f.bd.length && L <= 5 ? `<div class="qmedia"><img src="${K.backdrop(f, 0, "s1440")}" alt=""></div>` : "",
        options: opts({ label: K.country(right) }, K.shuffle(all).slice(0, 3).map((c) => ({ label: K.country(c) }))), explain: `Kraje produkcji: ${(f.c || []).map(K.country).join(", ")}.` };
    },
  };

  function pixelate(src, qEl, L) {
    const cv = $("#pix", qEl); if (!cv) return; const ctx = cv.getContext("2d"); const img = new Image();
    let level = params(L).pix, stopped = false, raf;
    const start = performance.now();
    img.onload = () => {
      const draw = () => {
        if (stopped) { ctx.imageSmoothingEnabled = true; ctx.drawImage(img, 0, 0, cv.width, cv.height); return; }
        const el = (performance.now() - start) / 1000; const block = Math.max(1, Math.round(level * Math.pow(0.86, el)));
        const w = Math.max(2, Math.ceil(cv.width / block)), h = Math.max(3, Math.ceil(cv.height / block));
        ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, 0, 0, w, h); ctx.drawImage(cv, 0, 0, w, h, 0, 0, cv.width, cv.height);
        if (block > 1) raf = requestAnimationFrame(draw);
      };
      draw();
    };
    img.src = src;
    run.pixStop = (all) => { stopped = true; cancelAnimationFrame(raf); if (all && img.complete) { ctx.imageSmoothingEnabled = true; ctx.drawImage(img, 0, 0, cv.width, cv.height); } };
  }

  /* ---------- UI ---------- */
  function view(root) {
    stopTimer(); run = null;
    const hist = (K.state.quiz.history || []).slice(-8).reverse();
    const days = new Set((K.state.quiz.history || []).filter((h) => h.mode === "dzienny").map((h) => h.date));
    let streak = 0; for (let d = K.todayISO(); days.has(d); d = K.addDays(d, -1)) streak++;
    if (!streak && days.has(K.addDays(K.todayISO(), -1))) { for (let d = K.addDays(K.todayISO(), -1); days.has(d); d = K.addDays(d, -1)) streak++; }
    root.innerHTML = `<div class="wrap"><section>
      <div class="sec-head"><h1>Quizy i testy</h1><p class="small">Wszystkie pytania powstają z danych portalu: kadrów, zmierzonych palet, obsady i ocen. Poziom trudności 1–10 możesz zmienić także w trakcie testu.</p></div>
      <div class="card pad" style="background:var(--ink);color:var(--paper);margin-bottom:24px;box-shadow:var(--sh) var(--sh) 0 var(--pink)">
        <div class="row between"><div><span class="tag y">Test dnia</span><h2 style="margin-top:8px;color:var(--paper)">5 pytań, ten sam zestaw przez cały dzień</h2><p class="small" style="margin:6px 0 0;opacity:.8">Poziom 5, losowe tryby, pula: Twoja lista i polecane.${streak ? ` · Twoja seria: <b>${streak} ${streak === 1 ? "dzień" : "dni"}</b>` : ""}${days.has(K.todayISO()) ? " · dzisiejszy test zaliczony ✓" : ""}</p></div><button class="btn y" data-daily>Start →</button></div></div>
      <div class="qmodes">${MODES.map((m) => `<button class="card qmode" data-mode="${m.id}" aria-pressed="${cfg.mode === m.id}" style="background:${m.bg};${m.fg ? "color:" + m.fg : ""}"><span class="ico">${m.ico}</span><h3>${m.name}</h3><span class="small">${m.desc}</span></button>`).join("")}</div>
      <div class="card pad" style="margin-top:24px"><div class="fgrid">
        <div><label class="f" for="qlvl">Poziom trudności: <b id="qlvlv">${cfg.level}</b>/10</label><input id="qlvl" type="range" min="1" max="10" value="${cfg.level}" style="width:100%;accent-color:var(--pink)"><p class="xs muted" id="qlvld">${lvlDesc(cfg.level)}</p></div>
        <div><label class="f" for="qpool">Pula filmów</label><select id="qpool">${[["mine", "Moja lista (chcę obejrzeć i obejrzane)"], ["watched", "Tylko obejrzane"], ["rec", "Polecane"], ["all", "Wszystko"]].map(([v, l]) => `<option value="${v}" ${cfg.pool === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div><label class="f" for="qcount">Liczba pytań</label><select id="qcount">${[5, 10, 15, 20, 30].map((n) => `<option ${cfg.count === n ? "selected" : ""}>${n}</option>`).join("")}</select></div>
        <div style="display:flex;align-items:end"><button class="btn p" data-start style="width:100%">Rozpocznij test →</button></div>
      </div></div>
      ${hist.length ? `<section><div class="sec-head"><h2>Ostatnie wyniki</h2></div><div class="card scroll-x"><table class="table"><thead><tr><th>Data</th><th>Tryb</th><th>Poziom</th><th>Wynik</th><th>Punkty</th></tr></thead><tbody>${hist.map((h) => `<tr><td class="mono">${esc(h.date)}</td><td>${esc((MODES.find((m) => m.id === h.mode) || {}).name || h.mode)}</td><td class="mono">${esc(h.level)}</td><td class="mono">${h.correct}/${h.total}</td><td class="mono">${h.points}</td></tr>`).join("")}</tbody></table></div></section>` : ""}
    </section></div>`;
    root.onclick = (e) => {
      const t = e.target.closest("button"); if (!t) return;
      if (t.dataset.mode) { cfg.mode = t.dataset.mode; $$("[data-mode]", root).forEach((b) => b.setAttribute("aria-pressed", b === t)); persist(); }
      if (t.hasAttribute("data-start")) start(root, false);
      if (t.hasAttribute("data-daily")) start(root, true);
    };
    $("#qlvl", root).oninput = (e) => { cfg.level = +e.target.value; $("#qlvlv").textContent = cfg.level; $("#qlvld").textContent = lvlDesc(cfg.level); persist(); };
    $("#qpool", root).onchange = (e) => { cfg.pool = e.target.value; persist(); };
    $("#qcount", root).onchange = (e) => { cfg.count = +e.target.value; persist(); };
  }
  function lvlDesc(L) { const p = params(L); return `${p.timer ? p.timer + " s na odpowiedź" : "bez limitu czasu"} · ${p.similar ? "podobne odpowiedzi" : "łatwe do odróżnienia odpowiedzi"}${p.zoom > 1 ? ` · zbliżenie kadru ×${p.zoom.toFixed(1)}` : ""}${p.gray ? " · czerń i biel" : ""}${p.original ? " · tytuły oryginalne" : ""} · mnożnik punktów ×${p.mult}`; }
  function persist() { K.state.quiz.cfg = { ...cfg }; K.save(); }

  function start(root, daily) {
    const P = daily ? K.list.filter((f) => ["want", "watched", "rec"].includes(K.status(f))) : pool();
    if (daily) { const r = K.rng("quiz" + K.dayKey()); const orig = Math.random; Math.random = r; run = { daily: true, rnd: r, orig }; }
    run = Object.assign(run || {}, { root, P, i: 0, total: daily ? 5 : cfg.count, level: daily ? 5 : cfg.level, mode: daily ? "mix" : cfg.mode, correct: 0, points: 0, streak: 0, answers: [] });
    if (daily) { run.qs = []; for (let i = 0; i < 5; i++) run.qs.push(makeQ(run.mode, run.level, P)); Math.random = run.orig; }
    next();
  }
  function makeQ(mode, L, P) {
    const ids = Object.keys(G);
    for (let t = 0; t < 12; t++) { const m = mode === "mix" ? K.pick(ids) : mode; try { const q = G[m](L, P); if (q && (q.type === "order" || (q.options && q.options.length >= 2 && q.options.some((o) => o.ok)))) { q.mode = m; return q; } } catch (e) { /* not enough data, retry */ } }
    return G.rok(L, K.list);
  }
  function next() {
    stopTimer();
    const r = run; if (!r) return;
    if (r.i >= r.total) return finish();
    const q = r.daily ? r.qs[r.i] : makeQ(r.mode, r.level, r.P);
    r.q = q; r.t0 = performance.now(); r.locked = false;
    const pr = params(r.level);
    r.root.innerHTML = `<div class="wrap"><section><div class="card qstage">
      <div class="qhead"><span class="tag k">${r.i + 1}/${r.total}</span><span class="tag y">${esc((MODES.find((m) => m.id === q.mode) || {}).name || "")}</span><div class="qprog"><i style="width:${(r.i / r.total) * 100}%"></i></div>
        <label class="row small" style="gap:6px">Poziom <input type="range" min="1" max="10" value="${r.level}" id="lvlrun" style="width:110px;accent-color:var(--pink)" ${r.daily ? "disabled" : ""}><b class="mono" id="lvlrunv">${r.level}</b></label>
        <span class="mono small">${r.points} pkt${r.streak > 1 ? ` · seria ${r.streak}🔥` : ""}</span><span class="qtimer" id="qt">${pr.timer ? pr.timer : "∞"}</span><button class="btn sm" data-quit>Zakończ</button></div>
      <p class="qq">${esc(q.q)}</p>${q.media || ""}
      ${q.type === "order" ? orderHTML(q) : `<div class="qopts" style="${q.options.length === 2 ? "grid-template-columns:1fr 1fr" : ""}">${q.options.map((o, i) => `<button class="qopt" data-opt="${i}">${o.img ? `<img src="${o.img}" alt="" style="width:46px;height:69px;object-fit:cover;border:2px solid var(--ink)">` : `<b>${L4[i]}</b>`}<span>${o.html || esc(o.label)}</span></button>`).join("")}</div>`}
      <div id="qexp"></div></div></section></div>`;
    if (q.mount) q.mount(r.root);
    const stage = $(".qstage", r.root); if (stage) window.scrollTo({ top: Math.max(0, stage.getBoundingClientRect().top + window.scrollY - (document.querySelector("header.top")?.offsetHeight || 70) - 12), behavior: "instant" });
    const lr = $("#lvlrun"); lr && (lr.oninput = (e) => { r.level = +e.target.value; $("#lvlrunv").textContent = r.level; cfg.level = r.level; persist(); });
    r.root.onclick = (e) => {
      const t = e.target.closest("button"); if (!t) return;
      if (t.hasAttribute("data-quit")) return finish();
      if (t.dataset.opt !== undefined && !r.locked) answer(+t.dataset.opt);
      if (t.hasAttribute("data-next")) { r.i++; next(); }
      if (t.dataset.mv) moveOrder(t);
      if (t.hasAttribute("data-check") && !r.locked) answerOrder();
    };
    document.onkeydown = (e) => { if (!run || !document.body.contains(r.root) || /input|select/i.test(document.activeElement.tagName)) return; const k = String(e.key || '').toUpperCase(); const i = L4.indexOf(k); if (!r.locked && i >= 0 && q.options && i < q.options.length) answer(i); else if (r.locked && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); r.i++; next(); } };
    if (pr.timer) { let left = pr.timer; timerId = setInterval(() => { left--; const el = $("#qt"); if (el) { el.textContent = left; el.style.color = left <= 5 ? "var(--red)" : ""; } if (left <= 0) { stopTimer(); if (!r.locked) (q.type === "order" ? answerOrder() : answer(-1)); } }, 1000); }
  }
  function orderHTML(q) {
    run.order = K.shuffle(q.films.map((f) => f.id));
    return `<ol class="qorder" id="qorder">${run.order.map((id) => orderLi(K.films[id])).join("")}</ol><div class="row" style="margin-top:14px"><button class="btn p" data-check>Sprawdź</button></div>`;
  }
  const orderLi = (f) => `<li data-id="${f.id}">${f.p ? `<img src="${K.poster(f, "s166")}" alt="">` : ""}<b>${esc(title(f, run.level))}</b><span class="mv"><button class="btn sm" data-mv="up" aria-label="W górę">↑</button><button class="btn sm" data-mv="down" aria-label="W dół">↓</button></span></li>`;
  function moveOrder(btn) { const li = btn.closest("li"); if (btn.dataset.mv === "up" && li.previousElementSibling) li.parentNode.insertBefore(li, li.previousElementSibling); if (btn.dataset.mv === "down" && li.nextElementSibling) li.parentNode.insertBefore(li.nextElementSibling, li); }
  function score(ok) {
    const r = run, pr = params(r.level); const el = (performance.now() - r.t0) / 1000;
    if (!ok) { r.streak = 0; return 0; }
    r.streak++; r.correct++;
    const tb = pr.timer ? Math.max(0, 1 - el / pr.timer) * 50 : 0;
    const pts = Math.round((100 + tb) * pr.mult * (1 + Math.min(r.streak - 1, 5) * 0.1));
    r.points += pts; return pts;
  }
  function answer(i) {
    const r = run, q = r.q; r.locked = true; stopTimer();
    const ok = i >= 0 && q.options[i].ok; const pts = score(ok);
    $$(".qopt").forEach((b, j) => { b.disabled = true; if (q.options[j].ok) b.classList.add("ok"); else if (j === i) b.classList.add("bad"); });
    if (q.reveal) q.reveal();
    explain(ok, pts, i < 0);
  }
  function answerOrder() {
    const r = run, q = r.q; r.locked = true; stopTimer();
    const got = $$("#qorder li").map((li) => li.dataset.id); const want = q.films.slice().sort((a, b) => a.y - b.y).map((f) => f.id);
    const ok = got.join() === want.join(); const pts = score(ok);
    $$("#qorder li").forEach((li) => { const pos = want.indexOf(li.dataset.id); li.style.background = got.indexOf(li.dataset.id) === pos ? "var(--green)" : "var(--red)"; li.style.color = "#121212"; li.querySelector(".mv").innerHTML = `<span class="tag k">${K.films[li.dataset.id].y}</span>`; });
    const chk = $("[data-check]"); if (chk) chk.remove();
    explain(ok, pts, false, `Poprawna kolejność: ${want.map((id) => `${K.films[id].t} (${K.films[id].y})`).join(" → ")}`);
  }
  function explain(ok, pts, timeout, extra) {
    const r = run, q = r.q, f = q.f;
    r.answers.push({ ok, id: f && f.id, mode: q.mode });
    $("#qexp").innerHTML = `<div class="qexp"><div class="row between"><h3>${ok ? `Dobrze! +${pts} pkt` : timeout ? "Czas minął" : "Niestety"}</h3><button class="btn y" data-next>${r.i + 1 >= r.total ? "Wynik" : "Dalej"} → <span class="xs mono">Enter</span></button></div>
      <p class="small" style="margin:8px 0 0">${f ? `<b>${esc(f.t)}</b>${f.o !== f.t ? ` (${esc(f.o)})` : ""}, ${f.y || ""}${f.dir && f.dir.length ? `, reż. ${esc(f.dir.join(", "))}` : ""}. ` : ""}${esc(extra || q.explain || "")}</p>${q.after || ""}
      ${f ? `<div class="row" style="margin-top:10px;gap:6px"><button class="btn sm" data-film="${f.id}">Karta filmu</button>${f.imdb ? `<a class="btn sm" href="https://www.imdb.com/title/${f.imdb}/" target="_blank" rel="noopener">IMDb ↗</a>` : ""}${f.jw ? `<a class="btn sm" href="https://www.justwatch.com${f.jw}" target="_blank" rel="noopener">JustWatch ↗</a>` : ""}</div>` : ""}</div>`;
    $("[data-next]").focus({ preventScroll: true });
  }
  function finish() {
    stopTimer(); const r = run; if (!r) return; document.onkeydown = null;
    const answered = r.answers.length;
    if (answered) { K.state.quiz.history = [...(K.state.quiz.history || []), { date: K.todayISO(), mode: r.daily ? "dzienny" : r.mode, level: r.level, correct: r.correct, total: answered, points: r.points }].slice(-100); const key = (r.daily ? "dzienny" : r.mode) + ":" + r.level; K.state.quiz.best[key] = Math.max(K.state.quiz.best[key] || 0, r.points); K.save(); }
    const pct = answered ? Math.round((r.correct / answered) * 100) : 0;
    const verdict = pct >= 90 ? "Mistrz kinematografii" : pct >= 70 ? "Kinoman pełną gębą" : pct >= 50 ? "Solidny widz" : pct >= 30 ? "Niedzielny widz" : "Pora na seans";
    const missed = r.answers.filter((a) => !a.ok && a.id).map((a) => K.films[a.id]).filter(Boolean);
    r.root.innerHTML = `<div class="wrap"><section><div class="card qstage" style="background:var(--yellow);color:#121212">
      <p class="mono">${r.daily ? "Test dnia" : esc((MODES.find((m) => m.id === r.mode) || {}).name)} · poziom ${r.level}</p>
      <div class="result-big">${r.correct}/${answered}</div><h2 style="margin:10px 0">${verdict}</h2><p class="mono">${r.points} pkt · ${pct}%</p>
      <div class="row" style="margin-top:18px"><button class="btn k" data-again>Jeszcze raz</button><a class="btn" href="#/quiz" data-back>Inne tryby</a></div></div>
      ${missed.length ? `<section><div class="sec-head"><h2>Do nadrobienia</h2><p class="small muted">Tytuły, przy których była błędna odpowiedź</p></div><div class="rail">${missed.map((f) => `<button class="pc" data-film="${f.id}"><div class="pc-img">${f.p ? `<img src="${K.poster(f)}" alt="">` : ""}</div><div class="pc-b"><div class="pc-t">${esc(f.t)}</div></div></button>`).join("")}</div></section>` : ""}
    </section></div>`;
    r.root.onclick = (e) => { if (e.target.closest("[data-again]")) start(r.root, r.daily); if (e.target.closest("[data-back]")) { e.preventDefault(); view(r.root); } };
  }
  function stopTimer() { clearInterval(timerId); timerId = null; }

  window.Quiz = { view, MODES, G, params };
})();
