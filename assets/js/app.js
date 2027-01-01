/* KINOMAN views & router */
(function () {
  "use strict";
  const { $, $$, esc, D } = K;
  const main = () => $("#main");
  const ST_LABEL = { watched: "Obejrzane", watching: "W trakcie", want: "Chcę obejrzeć", drop: "Porzucone", rec: "Polecane", none: "—" };
  const ST_SHORT = { watched: "Obejrzane", watching: "W trakcie", want: "Na liście", drop: "Porzucone", rec: "Polecane" };
  const ST_CLASS = { watched: "st-watched", watching: "st-watching", want: "st-want", drop: "st-drop", rec: "st-rec" };
  const ui = { bulk: false, sel: new Set(), hideSeen: false, tab: "want", q: "", sort: "match", plat: new Set(), kind: "any", genre: "", decade: "", maxRt: 0, type: "", mine: false, limit: 60 };

  /* ---------- theme ---------- */
  function applyTheme() {
    const t = K.state.prefs.theme;
    const dark = t === "dark" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }

  /* ---------- poster card ---------- */
  function card(f, opts = {}) {
    const st = K.status(f), u = K.u(f.id);
    const plats = K.availableTo(f, ["free", "sub"]);
    const seenP = new Set();
    const icons = plats.filter((o) => !seenP.has(o.t) && seenP.add(o.t)).slice(0, 5).map((o) => `<img loading="lazy" src="${K.icon(o)}" alt="${esc(o.p)}" title="${esc(K.OFFER_LABEL[o.k] + ": " + o.p)}">`).join("");
    const tv = K.tvFor(f.id).length;
    const r = K.rating(f), b = K.band(r);
    const score = r ? `<span class="score mine" style="--bc:${b.c}" title="${esc("Twoja ocena: " + K.ratingLabel(r))}">${r}</span>` : f.sc && f.sc.imdb ? `<span class="score" title="IMDb">★ ${f.sc.imdb}</span>` : "";
    const seen = st === "watched", vc = seen ? K.viewCount(f) : 0;
    const pal = f.pal ? `<div class="pal" aria-hidden="true">${f.pal.c.map((c) => `<i style="--c:${c[0]};--s:${c[1]}"></i>`).join("")}</div>` : "";
    const sel = ui.bulk && ui.sel.has(f.id);
    return `<div class="pcw ${sel ? "is-sel" : ""}"${opts.noSticker ? " data-ns" : ""}><button class="pc ${seen ? "is-watched" : ""}" data-film="${f.id}" aria-label="${esc(f.t)}, ${f.y || ""}${seen ? ", obejrzany" : ""}${r ? ", ocena " + r : ""}">
      ${st !== "none" && !opts.noSticker ? `<span class="sticker ${ST_CLASS[st] || ""}">${ST_SHORT[st]}${vc > 1 ? " ×" + vc : ""}</span>` : ""}
      ${score}
      <div class="pc-img">${f.p ? `<img loading="lazy" src="${K.poster(f)}" alt="">` : `<div class="noimg">${esc(f.t)}</div>`}</div>
      ${pal}
      <div class="pc-b">
        <div class="pc-t">${esc(f.t)}</div>
        <div class="pc-m">${f.y || ""}${f.type === "SHOW" ? " · serial" : ""}${f.rt ? " · " + K.fmtRuntime(f.rt) : ""}${f.dir && f.dir.length ? " · " + esc(f.dir[0]) : ""}</div>
        <div class="pc-plat">${icons || (f.of && f.of.length ? `<span class="tag">VOD płatny</span>` : `<span class="tag">brak VOD</span>`)}${tv ? `<span class="tag p">TV ×${tv}</span>` : ""}</div>
      </div></button>${ui.bulk ? `<span class="selbox" aria-hidden="true">${sel ? "✓" : ""}</span>` : `<button class="qw ${seen ? "on" : ""}" data-qw="${f.id}" aria-pressed="${seen}" title="${seen ? "Obejrzane — kliknij, aby cofnąć" : "Oznacz jako obejrzane"}" aria-label="${seen ? "Cofnij obejrzenie" : "Oznacz jako obejrzane"}: ${esc(f.t)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.2"/></svg>${seen ? "<b>✓</b>" : ""}</button>`}</div>`;
  }

  K.card = card;
  /* ---------- START ---------- */
  function monthlySection() {
    if (!K.monthly?.picks.length) return "";
    const { month, picks } = K.monthly;
    const label = K.plDate(month + "-01", { month: "long", year: "numeric" });
    return `<section id="monthly" aria-labelledby="monthly-title">
      <div class="sec-head">
        <div class="row"><h2 id="monthly-title">Twoja dziesiątka</h2><span class="tag y">${esc(label)}</span></div>
        <div class="row"><button class="btn sm" data-slide="-1" aria-label="Poprzednie filmy" aria-controls="monthly-films">←</button>
        <button class="btn sm" data-slide="1" aria-label="Następne filmy" aria-controls="monthly-films">→</button></div>
      </div>
      <div class="rail" id="monthly-films" tabindex="0" aria-label="Filmy miesiąca">${picks.map(({ f, why, news, vod }) =>
        `<article><div class="mono xs">${vod ? "W VOD" : "Premiera"} · ${esc(K.plDate(news, { day: "numeric", month: "short", year: "numeric" }))}</div>
        ${card(f)}<p class="small">${esc(why)}</p></article>`).join("")}</div>
    </section>`;
  }
  function viewStart() {
    const d = K.daily();
    const all = K.list;
    const want = all.filter((f) => K.status(f) === "want").length + D.unresolved.length;
    const watched = all.filter((f) => K.status(f) === "watched");
    const hours = Math.round(watched.reduce((s, f) => s + (f.rt || 0), 0) / 60);
    const rec = all.filter((f) => K.status(f) === "rec").length;
    const p = d.pick;
    const upcoming = (D.tv.airings || []).filter((a) => a.date >= K.todayISO() && ["want", "rec"].includes(K.status(K.films[a.id]))).slice(0, 8);
    const colors = ["y", "p", "b", "g", "o", "l"];
    const bg = { y: "var(--yellow)", p: "var(--pink)", b: "var(--cyan)", g: "var(--green)", o: "var(--orange)", l: "var(--lilac)" };
    const mineAvail = all.filter((f) => K.status(f) === "want" && K.onMyPlatforms(f));
    main().innerHTML = `
    <div class="wrap">
      <div class="hero">
        <div>
          <p class="mono xs">${esc(K.plDate(K.todayISO(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }))} · dane z ${esc((D.generated || "").slice(0, 10))}</p>
          <h1 class="hero-title">Kino<br><span>man</span></h1>
          <p class="hero-sub">Twoja lista z Instagrama, ${rec} poleceń dobranych do Twojego gustu, polskie platformy i program TV w jednym miejscu.</p>
          <div class="kpis" role="list">
            <div class="kpi" role="listitem"><b>${want}</b><span>do obejrzenia</span></div>
            <div class="kpi" role="listitem"><b>${watched.length}</b><span>obejrzane</span></div>
            <a class="kpi kpi-link ${K.R.toRate().length ? "hot" : ""}" role="listitem" href="#/oceny?tryb=${K.R.toRate().length ? "ocen" : "widzialem"}" title="${K.R.toRate().length ? "Oceń obejrzane filmy po kolei" : "Wszystkie obejrzane mają ocenę — sprawdź, co jeszcze widziałeś"}"><b>${K.R.toRate().length}</b><span>do oceny →</span></a>
            <div class="kpi" role="listitem"><b>${K.R.num(K.ratingStats(watched.map(K.rating)).mean)}</b><span>średnia ocena</span></div>
            <div class="kpi" role="listitem"><b>${hours}</b><span>godzin kina</span></div>
            <div class="kpi" role="listitem"><b>${rec}</b><span>polecane</span></div>
          </div>
          <div class="row" style="margin-top:22px">
            <a class="btn y" href="#/filmy">Moja lista →</a>${K.R.toRate().length ? `<a class="btn g" href="#/oceny?tryb=ocen">Oceń obejrzane (${K.R.toRate().length})</a>` : `<a class="btn g" href="#/oceny?tryb=widzialem">Co już widziałem?</a>`}<a class="btn p" href="#/quiz">Test dnia</a><a class="btn" href="#/tv">Program TV</a>
          </div>
        </div>
        ${p ? `<article class="card pick">
          <div class="pick-img" style="background-image:url('${K.backdrop(p, 0, "s1440")}')"><span class="sticker">Polecajka dnia</span></div>
          <div class="pick-body">
            <h2 style="text-transform:none">${esc(p.t)} <span class="muted mono" style="font-size:1rem">${p.y || ""}</span></h2>
            <p class="small" style="margin:0">${esc((p.d || "").slice(0, 260))}${(p.d || "").length > 260 ? "…" : ""}</p>
            <div class="row small">${whyLine(p)}</div>
            <div class="row"><button class="btn y" data-film="${p.id}">Szczegóły</button>${whereShort(p)}</div>
          </div></article>` : ""}
      </div>

      ${monthlySection()}
      <section>
        <div class="sec-head"><h2>Co dziś obejrzeć?</h2><p class="small muted">Wybierz, ile masz czasu i jak chcesz oglądać. Kolejność uwzględnia Twoje oceny i rankingi twórców.</p></div>
        <div class="card pad" style="background:var(--lilac);color:#121212">
          <div class="row" style="gap:8px">
            <div class="seg" role="group" aria-label="Czas">${[[0, "Dowolnie"], [100, "≤ 100 min"], [130, "≤ 130 min"], [999, "Serial"]].map(([v, l]) => `<button data-tn-time="${v}" aria-pressed="${(ui.tnTime || 0) === v}">${l}</button>`).join("")}</div>
            <div class="seg" role="group" aria-label="Dostęp">${[["any", "Gdziekolwiek"], ["mine", "Moje platformy"], ["free", "Za darmo"], ["tv", "Dziś w TV"]].map(([v, l]) => `<button data-tn-acc="${v}" aria-pressed="${(ui.tnAcc || "any") === v}">${l}</button>`).join("")}</div>
          </div>
          <div class="grid g-posters" id="tonight" style="margin-top:16px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${tonight().map((f) => card(f)).join("") || `<div class="empty">Brak pasujących tytułów. Zmień kryteria.</div>`}</div>
        </div>
      </section>

      <section>
        <div class="sec-head"><h2>Ciekawostki dnia</h2><p class="small muted">Zmieniają się codziennie, także offline. Każda ciekawostka pochodzi z Wikidata, JustWatch, IMDb lub z pomiaru kolorów w kadrach.</p></div>
        <div class="grid g-3">${d.facts.map((t, i) => fact(t, bg[colors[i % colors.length]])).join("") || `<div class="empty">Brak ciekawostek na dziś.</div>`}</div>
      </section>

      ${d.leaving.length ? `<section><div class="sec-head"><h2>Ostatnia szansa</h2><p class="small muted">Tytuły z Twoich list, które według JustWatch znikną z abonamentu w ciągu 21 dni.</p></div>
        <div class="rail">${dedupe(d.leaving.map((t) => t.id)).map((id) => card(K.films[id])).join("")}</div></section>` : ""}

      ${(() => { const since = K.addDays(K.todayISO(), -21); const L = all.filter((f) => ["want", "rec"].includes(K.status(f)) && (f.of || []).some((o) => (o.k === "sub" || o.k === "free") && o.from && o.from >= since && o.from <= K.todayISO())).sort((a, b) => Math.max(...b.of.map((o) => (o.from ? Date.parse(o.from) : 0))) - Math.max(...a.of.map((o) => (o.from ? Date.parse(o.from) : 0)))); return L.length ? `<section><div class="sec-head"><h2>Nowe na platformach</h2><p class="small muted">Tytuły z Twoich list, które w ciągu ostatnich 21 dni weszły do abonamentu lub darmowej oferty (według JustWatch).</p></div><div class="rail">${L.slice(0, 20).map((f) => card(f)).join("")}</div></section>` : ""; })()}

      <section>
        <div class="sec-head"><h2>Najbliżej w TV</h2><a class="btn sm" href="#/tv">Cały program →</a></div>
        ${upcoming.length ? upcoming.map(tvRow).join("") : `<div class="empty">W najbliższych dniach żaden film z Twoich list nie jest w ramówkach ${D.tv.channels || ""} sprawdzanych stacji.</div>`}
      </section>

      <section>
        <div class="sec-head"><h2>Na Twoich platformach</h2>${K.state.platforms.length ? `<span class="tag">${mineAvail.length} tytułów</span>` : `<a class="btn sm y" href="#/platformy">Wybierz swoje platformy →</a>`}</div>
        ${K.state.platforms.length ? `<div class="rail">${mineAvail.slice(0, 20).map((f) => card(f)).join("")}</div>` : `<p class="muted">Zaznacz platformy, które masz. Wtedy tutaj pojawi się to, co możesz obejrzeć od razu.</p>`}
      </section>

      <section>
        <div class="sec-head"><h2>Najlepiej dopasowane polecenia</h2><a class="btn sm" href="#/filmy?tab=rec">Wszystkie polecane →</a></div>
        <div class="rail">${all.filter((f) => K.status(f) === "rec").sort((a, b) => a.rec.rank - b.rec.rank).slice(0, 16).map((f) => card(f)).join("")}</div>
      </section>
    </div>`;
  }
  const dedupe = (a) => [...new Set(a)];
  /* live personal score: rec rank + learned taste from rankings (no AI, recomputed on every rating) */
  let tasteCache = null, tasteKey = "";
  function taste() {
    const key = K.state.updated || "0";
    if (tasteCache && tasteKey === key) return tasteCache;
    const d = {}, a = {};
    K.rankPeople("dir").forEach((e) => (d[e.n] = e.score));
    K.rankPeople("act").forEach((e) => (a[e.n] = e.score));
    const g = {};
    K.list.forEach((f) => { const { w } = K.filmWeight(f); if (w) (f.g || []).forEach((x) => (g[x] = (g[x] || 0) + w)); });
    tasteKey = key; tasteCache = { d, a, g };
    return tasteCache;
  }
  K.personal = (f) => {
    const t = taste();
    const dir = (f.dir || []).reduce((s, n) => s + (t.d[n] || 0), 0);
    const act = (f.cast || []).slice(0, 6).reduce((s, c) => s + (t.a[c.n] || 0), 0);
    const gen = (f.g || []).reduce((s, x) => s + (t.g[x] || 0), 0) / 10;
    const base = f.rec ? Math.max(0, 30 - f.rec.rank / 10) / 3 : 2;
    return +(base + dir * 1.2 + act * 0.4 + gen + ((f.sc && f.sc.imdb) || 6.5) - 6.5).toFixed(2);
  };
  function tonight() {
    const T = ui.tnTime || 0, A = ui.tnAcc || "any";
    let L = K.list.filter((f) => ["want", "rec"].includes(K.status(f)));
    if (T === 999) L = L.filter((f) => f.type === "SHOW"); else if (T) L = L.filter((f) => f.type === "MOVIE" && f.rt && f.rt <= T);
    if (A === "mine") L = L.filter(K.onMyPlatforms);
    if (A === "free") L = L.filter((f) => (f.of || []).some((o) => o.k === "free"));
    if (A === "tv") { const ids = new Set((D.tv.airings || []).filter((x) => x.date === K.todayISO()).map((x) => x.id)); L = L.filter((f) => ids.has(f.id)); }
    if (A === "any") L = L.filter((f) => K.availableTo(f).length || K.tvFor(f.id).length);
    return L.sort((a, b) => K.personal(b) - K.personal(a)).slice(0, 6);
  }
  function fact(t, bg) {
    const f = t.id && K.films[t.id];
    const pal = t.pal ? `<div class="palbar" style="height:28px">${t.pal.map((c) => `<i style="--c:${c[0]};--s:${c[1]}"></i>`).join("")}</div>` : "";
    return `<article class="card fact" style="background:${bg}"><span class="k">${esc(t.k)}</span><p>${esc(t.x)}</p>${pal}
      <div class="row between">${f ? `<button class="btn sm" data-film="${f.id}">${esc(f.t)} →</button>` : "<span></span>"}${t.src ? `<a class="src" href="${esc(t.src)}" target="_blank" rel="noopener">źródło ↗</a>` : `<span class="src mono">pomiar Kinoman</span>`}</div></article>`;
  }
  function whyLine(f) {
    if (f.rec?.monthly) return `<span><span class="tag y">Twoja dziesiątka</span> ${esc(f.rec.monthly)}</span>`;
    if (f.rec) {
      const parts = [];
      if (f.rec.dir && f.rec.dir.length) parts.push(`ten sam reżyser co: <b>${esc(f.rec.dir.slice(0, 2).join(", "))}</b>`);
      if (f.rec.sim && f.rec.sim.length) parts.push(`JustWatch uznaje za podobny do: <b>${esc(f.rec.sim.slice(0, 3).join(", "))}</b>`);
      return `<span><span class="tag l">Dlaczego?</span> ${parts.join(" · ")}</span>`;
    }
    if (f.src && f.src.from) return `<span><span class="tag y">Źródło</span> zapisane z: ${esc(f.src.from)}</span>`;
    return "";
  }
  function whereShort(f) {
    const a = K.availableTo(f, ["free", "sub"]);
    if (a.length) return `<span class="tag g">${esc(dedupe(a.map((o) => o.p)).slice(0, 3).join(" · "))}</span>`;
    if ((f.of || []).length) return `<span class="tag o">wypożyczenie / zakup</span>`;
    return `<span class="tag">brak w polskim VOD</span>`;
  }
  function tvRow(a) {
    const f = K.films[a.id];
    return `<div class="tvrow"><div class="tm">${esc(a.time)}<div class="xs mono muted">${esc(K.plDate(a.date, { day: "numeric", month: "short" }))}</div></div>
      ${f.p ? `<img loading="lazy" src="${K.poster(f, "s166")}" alt="">` : "<span></span>"}
      <div><button class="btn sm" data-film="${f.id}" style="text-transform:none">${esc(f.t)}</button> <span class="tag k">${esc(a.channel)}</span> ${K.status(f) === "rec" ? '<span class="tag l">polecany</span>' : ""}<div class="xs muted">${esc(a.genre || "")}</div></div>
      <div class="row" style="gap:6px"><a class="btn sm" href="${esc(a.url)}" target="_blank" rel="noopener">Teleman ↗</a><button class="btn sm y" data-ics="${esc(a.id + "|" + a.date + "|" + a.time + "|" + a.channel)}">+ Kalendarz</button></div></div>`;
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tn-time],[data-tn-acc]"); if (!t) return;
    if (t.dataset.tnTime !== undefined) ui.tnTime = +t.dataset.tnTime; if (t.dataset.tnAcc) ui.tnAcc = t.dataset.tnAcc;
    const box = $("#tonight"); if (!box) return;
    t.parentNode.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === t));
    box.innerHTML = tonight().map((f) => card(f)).join("") || `<div class="empty">Brak pasujących tytułów. Zmień kryteria.</div>`;
  });

  /* ---------- FILMY (catalogue) ---------- */
  function filtered() {
    let L = K.list.slice();
    const tab = ui.tab;
    if (tab === "want") L = L.filter((f) => K.status(f) === "want");
    else if (tab === "rec") L = L.filter((f) => K.status(f) === "rec");
    else if (tab === "watched") L = L.filter((f) => K.status(f) === "watched");
    else if (tab === "drop") L = L.filter((f) => K.status(f) === "drop");
    else if (tab === "watching") L = L.filter((f) => K.status(f) === "watching");
    else if (tab === "torate") L = L.filter((f) => K.seen(f) && !K.rating(f));
    if (ui.hideSeen && !["watched", "torate"].includes(tab)) L = L.filter((f) => !K.seen(f));
    if (ui.rmin || ui.rmax < 100) L = L.filter((f) => { const r = K.rating(f); return r && r >= (ui.rmin || 1) && r <= ui.rmax; });
    const q = K.norm(ui.q);
    if (q) L = L.filter((f) => K.norm([f.t, f.o, (f.dir || []).join(" "), (f.cast || []).map((c) => c.n).join(" "), f.y].join(" ")).includes(q));
    if (ui.plat.size) L = L.filter((f) => (f.of || []).some((o) => ui.plat.has(o.t) && (ui.kind === "any" || o.k === ui.kind)));
    else if (ui.kind !== "any") L = L.filter((f) => (f.of || []).some((o) => o.k === ui.kind));
    if (ui.kind === "tv") L = K.list.filter((f) => K.tvFor(f.id).length && L.includes(f));
    if (ui.mine) L = L.filter(K.onMyPlatforms);
    if (ui.genre) L = L.filter((f) => (f.g || []).includes(ui.genre));
    if (ui.decade) L = L.filter((f) => f.y && Math.floor(f.y / 10) * 10 === +ui.decade);
    if (ui.maxRt) L = L.filter((f) => f.rt && f.rt <= ui.maxRt);
    if (ui.type) L = L.filter((f) => f.type === ui.type);
    const s = ui.sort;
    const by = {
      match: (a, b) => (a.rec ? a.rec.rank : -1) - (b.rec ? b.rec.rank : -1) || (b.sc?.imdb || 0) - (a.sc?.imdb || 0),
      imdb: (a, b) => (b.sc?.imdb || 0) - (a.sc?.imdb || 0),
      you: (a, b) => K.personal(b) - K.personal(a),
      watched: (a, b) => String(K.u(b.id).watchedAt || "").localeCompare(String(K.u(a.id).watchedAt || "")),
      mine: (a, b) => (K.rating(b) || 0) - (K.rating(a) || 0) || String(K.u(b.id).watchedAt || "").localeCompare(String(K.u(a.id).watchedAt || "")),
      new: (a, b) => (b.y || 0) - (a.y || 0), old: (a, b) => (a.y || 9999) - (b.y || 9999),
      short: (a, b) => (a.rt || 999) - (b.rt || 999), az: (a, b) => a.t.localeCompare(b.t, "pl"),
      pop: (a, b) => (b.sc?.votes || 0) - (a.sc?.votes || 0),
    }[s];
    return L.sort(by);
  }
  function viewFilms(params) {
    if (params.get("tab")) ui.tab = params.get("tab");
    ui.bulk = false; ui.sel.clear();
    const cnt = (st) => K.list.filter((f) => K.status(f) === st).length;
    const genres = dedupe(K.list.flatMap((f) => f.g || [])).sort((a, b) => a.localeCompare(b, "pl"));
    const decades = dedupe(K.list.map((f) => f.y && Math.floor(f.y / 10) * 10).filter(Boolean)).sort();
    const plats = Object.values(K.platforms).sort((a, b) => b.ids.size - a.ids.size);
    main().innerHTML = `<div class="wrap"><section>
      <div class="sec-head"><h1>Filmy i seriale</h1><p class="small muted">Kliknij plakat, aby zobaczyć szczegóły, oznaczyć film jako obejrzany i wystawić ocenę.</p></div>
      <div class="card toolbar">
        <div class="row between">
          <div class="seg" role="group" aria-label="Lista">
            ${[["want", "Do obejrzenia", cnt("want")], ["rec", "Polecane", cnt("rec")], ["watching", "W trakcie", cnt("watching")], ["watched", "Obejrzane", cnt("watched")], ["torate", "Do oceny", K.R.toRate().length], ["drop", "Porzucone", cnt("drop")], ["all", "Wszystko", K.list.length], ["confirm", "Do potwierdzenia", D.unresolved.length]].map(([k, l, n]) => `<button data-tab="${k}" aria-pressed="${ui.tab === k}">${l}<span class="n">${n}</span></button>`).join("")}
          </div>
          <div class="row" style="gap:8px;flex:1;min-width:220px;max-width:420px"><label class="sr-only" for="q">Szukaj</label><input id="q" type="search" placeholder="Szukaj: tytuł, reżyser, aktor, rok…" value="${esc(ui.q)}"></div>
        </div>
        <div class="row" style="gap:8px;margin-top:10px"><button class="chip" data-hideseen aria-pressed="${ui.hideSeen}">Ukryj obejrzane</button><button class="chip" data-bulk aria-pressed="${ui.bulk}">☐ Zaznacz wiele</button><a class="chip" href="#/oceny?tryb=widzialem">Tryb „Widziałem?” →</a></div>
        <div id="bulkbar"></div>
        <details class="filters" ${ui.plat.size || ui.genre || ui.decade || ui.kind !== "any" ? "open" : ""}><summary class="btn sm">Filtry i sortowanie ▾</summary>
          <div class="fgrid">
            <div><label class="f" for="sort">Sortuj</label><select id="sort">${[["match", "Dopasowanie"], ["you", "Dla Ciebie (na żywo)"], ["imdb", "Ocena IMDb"], ["pop", "Popularność"], ["mine", "Moja ocena"], ["watched", "Data obejrzenia"], ["new", "Najnowsze"], ["old", "Najstarsze"], ["short", "Najkrótsze"], ["az", "A–Z"]].map(([v, l]) => `<option value="${v}" ${ui.sort === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
            <div><label class="f" for="kind">Dostęp</label><select id="kind">${[["any", "Dowolny"], ["free", "Za darmo"], ["sub", "Abonament"], ["rent", "Wypożyczenie"], ["buy", "Zakup"], ["tv", "W TV (14 dni)"]].map(([v, l]) => `<option value="${v}" ${ui.kind === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
            <div><label class="f" for="genre">Gatunek</label><select id="genre"><option value="">Wszystkie</option>${genres.map((g) => `<option ${ui.genre === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></div>
            <div><label class="f" for="decade">Dekada</label><select id="decade"><option value="">Wszystkie</option>${decades.map((d) => `<option value="${d}" ${+ui.decade === d ? "selected" : ""}>${d}s</option>`).join("")}</select></div>
            <div><label class="f" for="rt">Maks. czas</label><select id="rt">${[[0, "Bez limitu"], [90, "≤ 90 min"], [110, "≤ 110 min"], [130, "≤ 130 min"]].map(([v, l]) => `<option value="${v}" ${ui.maxRt === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
            <div><label class="f" for="rmin">Moja ocena od–do</label><div class="row" style="gap:6px;flex-wrap:nowrap"><input id="rmin" type="number" min="0" max="100" value="${ui.rmin || ""}" placeholder="1" aria-label="Ocena minimalna"><input id="rmax" type="number" min="1" max="100" value="${ui.rmax < 100 ? ui.rmax : ""}" placeholder="100" aria-label="Ocena maksymalna"></div></div>
            <div><label class="f" for="type">Typ</label><select id="type"><option value="">Filmy i seriale</option><option value="MOVIE" ${ui.type === "MOVIE" ? "selected" : ""}>Filmy</option><option value="SHOW" ${ui.type === "SHOW" ? "selected" : ""}>Seriale</option></select></div>
          </div>
          <p class="f" style="margin-top:14px">Platformy</p>
          <div class="row" style="gap:6px">${K.state.platforms.length ? `<button class="chip" data-mine aria-pressed="${ui.mine}">★ Tylko moje platformy</button>` : ""}${plats.map((p) => `<button class="chip" data-plat="${esc(p.t)}" aria-pressed="${ui.plat.has(p.t)}"><img src="${K.icon(p)}" alt="">${esc(p.p)} <span class="muted">${p.ids.size}</span></button>`).join("")}</div>
        </details>
      </div>
      <div id="results"></div></section></div>`;
    renderResults();
    $("#q").addEventListener("input", (e) => { ui.q = e.target.value; ui.limit = 60; renderResults(); });
    [["sort", "sort"], ["kind", "kind"], ["genre", "genre"], ["decade", "decade"], ["type", "type"]].forEach(([id, k]) => $("#" + id).addEventListener("change", (e) => { ui[k] = e.target.value; renderResults(); }));
    $("#rt").addEventListener("change", (e) => { ui.maxRt = +e.target.value; renderResults(); });
    $("#rmin").addEventListener("change", (e) => { ui.rmin = K.clampRating(e.target.value) || 0; renderResults(); });
    $("#rmax").addEventListener("change", (e) => { ui.rmax = K.clampRating(e.target.value) || 100; renderResults(); });
    bulkBar();
    main().addEventListener("click", filmsClicks);
  }
  function filmsClicks(e) {
    const t = e.target.closest("[data-tab],[data-plat],[data-mine],[data-more],[data-confirm],[data-hideseen],[data-bulk],[data-bact]");
    if (!t) return;
    if (t.hasAttribute("data-hideseen")) { ui.hideSeen = !ui.hideSeen; t.setAttribute("aria-pressed", ui.hideSeen); ui.limit = 60; renderResults(); }
    if (t.hasAttribute("data-bulk")) { ui.bulk = !ui.bulk; ui.sel.clear(); t.setAttribute("aria-pressed", ui.bulk); bulkBar(); renderResults(); }
    if (t.dataset.bact) bulkAct(t.dataset.bact);
    if (t.dataset.tab) { ui.tab = t.dataset.tab; $$("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", b === t)); ui.limit = 60; renderResults(); }
    if (t.dataset.plat) { ui.plat.has(t.dataset.plat) ? ui.plat.delete(t.dataset.plat) : ui.plat.add(t.dataset.plat); t.setAttribute("aria-pressed", ui.plat.has(t.dataset.plat)); renderResults(); }
    if (t.hasAttribute("data-mine")) { ui.mine = !ui.mine; t.setAttribute("aria-pressed", ui.mine); renderResults(); }
    if (t.hasAttribute("data-more")) { ui.limit += 60; renderResults(); }
    if (t.dataset.confirm) { const [title, id] = t.dataset.confirm.split("|"); K.state.confirm[title] = id || "none"; K.save(); K.toast("Zapisano. Dane filmu pojawią się po najbliższej aktualizacji."); renderResults(); }
  }
  /* bulk selection: pick many posters, then mark them in one go (one undo for the whole batch) */
  function bulkBar() {
    const bar = $("#bulkbar"); if (!bar) return;
    bar.innerHTML = ui.bulk ? `<div class="bulkbar"><b class="mono">${ui.sel.size} zaznaczonych</b><button class="btn sm g" data-bact="watched" ${ui.sel.size ? "" : "disabled"}>Obejrzane</button><button class="btn sm" data-bact="want" ${ui.sel.size ? "" : "disabled"}>Chcę obejrzeć</button><button class="btn sm" data-bact="unseen" ${ui.sel.size ? "" : "disabled"}>Nieobejrzane</button><span class="row" style="gap:4px"><label class="sr-only" for="brate">Ocena dla zaznaczonych</label><input id="brate" type="number" min="1" max="100" placeholder="ocena" style="width:84px;min-height:32px"><button class="btn sm y" data-bact="rate" ${ui.sel.size ? "" : "disabled"}>Oceń</button></span><button class="btn sm" data-bact="all">Zaznacz widoczne</button><button class="btn sm" data-bact="none" ${ui.sel.size ? "" : "disabled"}>Odznacz</button></div>` : "";
  }
  function bulkAct(a) {
    if (a === "all") { filtered().slice(0, ui.limit).forEach((f) => ui.sel.add(f.id)); bulkBar(); return renderResults(); }
    if (a === "none") { ui.sel.clear(); bulkBar(); return renderResults(); }
    const ids = [...ui.sel]; if (!ids.length) return;
    const snap = JSON.parse(JSON.stringify(K.state.films));
    let rate = null;
    if (a === "rate") { rate = K.clampRating($("#brate").value); if (!rate) return K.toast("Wpisz ocenę 1–100"); }
    ids.forEach((id) => {
      if (a === "watched") K.markWatched(id);
      if (a === "want") K.setU(id, { status: "want" });
      if (a === "unseen") K.unmarkWatched(id);
      if (a === "rate") K.markWatched(id, { rating: rate });
    });
    K._undo = null;
    const label = { watched: "jako obejrzane", want: "jako „chcę obejrzeć”", unseen: "jako nieobejrzane", rate: `oceną ${rate}` }[a];
    K.toast(`Oznaczono ${ids.length} ${label}`, { label: "Cofnij", run: () => { const now = Date.now(); ids.forEach((id) => (K.state.films[id] = snap[id] ? Object.assign({}, snap[id], { ts: now }) : { ts: now, cleared: 1 })); K.save(); renderResults(); } });
    ui.sel.clear(); bulkBar(); renderResults();
  }
  K.onCardClick = (id) => { if (!ui.bulk || !$("#results")) return false; ui.sel.has(id) ? ui.sel.delete(id) : ui.sel.add(id); bulkBar(); renderResults(); return true; };
  function renderResults() {
    const box = $("#results"); if (!box) return;
    if (ui.tab === "confirm") { box.innerHTML = confirmView(); return; }
    const L = filtered();
    box.innerHTML = `<p class="mono xs" style="margin:0 0 12px">${L.length} pozycji</p>` + (L.length ? `<div class="grid g-posters">${L.slice(0, ui.limit).map((f) => card(f, { noSticker: ui.tab !== "all" })).join("")}</div>${L.length > ui.limit ? `<div class="row" style="justify-content:center;margin-top:24px"><button class="btn y" data-more>Pokaż więcej (${L.length - ui.limit})</button></div>` : ""}` : `<div class="empty"><h3>Pusto</h3><p>${ui.tab === "watched" ? "Kliknij ikonę oka na plakacie albo użyj trybu „Widziałem?”, żeby zbudować historię i rankingi." : ui.tab === "torate" ? "Wszystkie obejrzane tytuły mają ocenę." : "Zmień filtry albo wyszukiwanie."}</p></div>`);
    if (ui.tab === "torate" && L.length) box.insertAdjacentHTML("afterbegin", `<div class="note" style="margin-bottom:12px">${L.length} obejrzanych bez oceny. <a class="btn sm y" href="#/oceny?tryb=ocen">Oceń je po kolei →</a></div>`);
  }
  function confirmView() {
    return `<div class="note warn" style="margin-bottom:16px">Te tytuły z Instagrama są niejednoznaczne albo nie ma ich w polskim katalogu JustWatch. Nie przypisałem ich na siłę. Wskaż właściwy film; wybór zapisze się w przeglądarce, a po synchronizacji z GitHubem trafi do kolejnej aktualizacji danych.</div>
    <div class="grid g-2">${D.unresolved.map((u) => {
      const chosen = K.state.confirm[u.title];
      return `<article class="card pad stack"><h3>${esc(u.title)} ${u.year ? `<span class="muted mono">${u.year}</span>` : ""}</h3>
        <p class="small muted">${esc(u.note || "")} ${u.instagram ? `<a href="${esc(u.instagram.split(";")[0])}" target="_blank" rel="noopener">post na Instagramie ↗</a>` : ""}</p>
        <div class="row" style="gap:6px">${u.cands.filter((c) => c.year).map((c) => `<button class="chip" data-confirm="${esc(u.title + "|" + c.id)}" aria-pressed="${chosen === c.id}">${c.weak ? "? " : ""}${esc(c.title)} (${c.year}${c.original !== c.title ? ", " + esc(c.original) : ""}) ${c.type === "SHOW" ? "· serial" : ""}</button>`).join("")}
        <button class="chip" data-confirm="${esc(u.title)}|none" aria-pressed="${chosen === "none"}">Żaden z tych</button></div>
        ${u.cands.some((c) => c.weak) ? `<p class="xs muted" style="margin:0">„?” oznacza kandydata bez zgodności słów w tytule. Pokazuję go, bo JustWatch zwraca go dla tego wyszukiwania.</p>` : ""}
        ${!u.cands.length ? `<p class="xs muted" style="margin:0">Brak wiarygodnych kandydatów w polskim katalogu JustWatch. Sprawdź tytuł na Filmwebie.</p>` : ""}
        <div class="links">${u.cands.slice(0, 3).map((c) => `<a class="tag" href="https://www.justwatch.com${esc(c.path)}" target="_blank" rel="noopener">${esc(c.title)} ${c.year} ↗</a>`).join("")}<a class="tag y" href="https://www.filmweb.pl/search#/?query=${encodeURIComponent(u.title)}" target="_blank" rel="noopener">Szukaj na Filmwebie ↗</a></div></article>`;
    }).join("")}</div>`;
  }

  /* ---------- FILM sheet ---------- */
  function openFilm(id) {
    const f = K.films[id]; if (!f) return;
    let dlg = $("#sheet");
    if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "sheet"; dlg.className = "sheet"; document.body.appendChild(dlg); dlg.addEventListener("close", () => { if (dlg._keys) dlg._keys(); if (location.hash.startsWith("#/film/")) history.back(); }); dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); }
    dlg.innerHTML = filmHTML(f); dlg.setAttribute("aria-label", f.t);
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    bindFilm(dlg, f);
  }
  function filmHTML(f) {
    const u = K.u(f.id), st = K.status(f), w = f.wd || {};
    const groups = ["free", "sub", "rent", "buy", "cinema"].map((k) => [k, (f.of || []).filter((o) => o.k === k)]).filter(([, a]) => a.length);
    const tv = K.tvFor(f.id);
    const scores = [f.sc?.imdb && `IMDb ${f.sc.imdb}`, f.sc?.tomato != null && `RT ${f.sc.tomato}%${f.sc.fresh ? " ✓" : ""}`, f.sc?.tmdb && `TMDB ${f.sc.tmdb.toFixed(1)}`, f.sc?.jw && `JustWatch ${f.sc.jw}%`].filter(Boolean);
    return `<div class="fh" style="background-image:url('${K.backdrop(f, 0)}')">
      <button class="iconbtn fh-close" data-close aria-label="Zamknij"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 5l14 14M19 5L5 19"/></svg></button>
      <div class="fh-in">${f.p ? `<img src="${K.poster(f, "s332")}" alt="Plakat: ${esc(f.t)}">` : ""}
        <div class="stack"><div class="row" style="gap:6px">${st !== "none" ? `<span class="tag ${st === "watched" ? "g" : st === "want" ? "y" : "l"}">${ST_LABEL[st]}</span>` : ""}${f.type === "SHOW" ? `<span class="tag b">serial${f.seasons ? " · sezony: " + f.seasons : ""}</span>` : ""}${scores.map((s) => `<span class="tag k" style="background:#121212;color:#fff;border-color:#fff">${s}</span>`).join("")}</div>
        <h1>${esc(f.t)}</h1><p class="mono" style="margin:0">${f.o !== f.t ? esc(f.o) + " · " : ""}${f.y || ""}${f.rt ? " · " + K.fmtRuntime(f.rt) : ""}${(f.g || []).length ? " · " + esc(f.g.join(", ")) : ""}</p></div></div></div>
    <div class="fbody">
      <div class="stack">
        <div class="card pad stack" style="background:var(--yellow);color:#121212">
          <div class="statusbar">${[["want", "Chcę obejrzeć"], ["watching", "W trakcie"], ["watched", st === "watched" ? "Obejrzane ✓" : "Widziałem"], ["drop", "Porzucone"]].map(([k, l]) => `<button class="btn ${st === k ? "k" : ""}" data-st="${k}" aria-pressed="${st === k}">${l}</button>`).join("")}${u.status && u.status !== "none" ? `<button class="btn sm" data-st="">Przywróć domyślny</button>` : ""}</div>
          ${K.R.widget(f)}
          <div class="row" style="gap:8px"><button class="btn sm ${K.liked(f) === 1 ? "g" : ""}" data-like="1">👍 Podobał się</button><button class="btn sm ${K.liked(f) === -1 ? "p" : ""}" data-like="-1">👎 Nie podobał się</button>
          ${st === "watched" ? `<label class="small row" style="gap:6px">Data obejrzenia <input type="date" data-date value="${esc(u.watchedAt || "")}" max="${K.todayISO()}" style="width:auto;min-height:36px"></label><button class="btn sm" data-rewatch title="Zapisz kolejny seans; obecna data i ocena trafią do historii">↻ Obejrzałem ponownie</button>` : ""}</div>
          ${st === "watched" && K.viewCount(f) > 1 ? `<div class="views"><span class="f">Historia seansów (${K.viewCount(f)})</span><ol>${K.views(f).map((v, i, a) => `<li class="mono small">${esc(v.d ? K.plDate(v.d, { day: "numeric", month: "short", year: "numeric" }) : "data nieznana")}${i === a.length - 1 ? ` · obecny${K.rating(f) ? " · " + K.rating(f) : ""}` : v.r ? ` · ocena ${v.r}` : ""}${i < a.length - 1 ? ` <button class="linkbtn" data-delview="${i}" aria-label="Usuń ten seans z historii">usuń</button>` : ""}</li>`).join("")}</ol></div>` : ""}
          <p class="xs mono" style="margin:0">Skróty: <kbd>W</kbd> widziałem / cofnij · cyfry = ocena (np. 7, 8 → 78)</p>
          <div><label class="f" for="note">Moja notatka</label><textarea id="note" data-note placeholder="Co zapamiętam z tego filmu?">${esc(u.note || "")}</textarea></div>
          ${f.seed && f.seed.note ? `<p class="xs mono" style="margin:0">Z historii rozmów: ${esc(f.seed.note)}</p>` : ""}
        </div>
        ${f.d ? `<div><h3>Opis</h3><p>${esc(f.d)}</p><p class="xs muted mono">Opis: JustWatch (PL)</p></div>` : ""}
        ${f.rec || f.src ? `<div class="note">${whyLine(f)}${f.rec && f.rec.imdb ? ` · IMDb ${f.rec.imdb} (${(f.rec.votes || 0).toLocaleString("pl-PL")} głosów)` : ""}
          ${f.src && f.src.ig && f.src.ig.length ? `<div class="links" style="margin-top:8px">${f.src.ig.map((l, i) => `<a class="tag p" href="${esc(l.trim())}" target="_blank" rel="noopener">post Instagram ${i + 1} ↗</a>`).join("")}${f.src.yt ? `<a class="tag" href="${esc(f.src.yt)}" target="_blank" rel="noopener">YouTube ↗</a>` : ""}${f.src.cinobo ? `<a class="tag g" href="${esc(f.src.cinobo)}" target="_blank" rel="noopener">Cinobo ↗</a>` : ""}</div>` : ""}
          ${f.src && f.src.why ? `<p class="xs" style="margin:6px 0 0">Dopasowanie tytułu: ${esc(f.src.why)}</p>` : ""}</div>` : ""}
        ${f.yt && f.yt.length ? `<div><h3>Zwiastun</h3><div data-yt="${esc(f.yt[0])}" class="yt" style="display:grid;place-items:center;cursor:pointer;background:#000 url('https://i.ytimg.com/vi/${esc(f.yt[0])}/hqdefault.jpg') center/cover"><span class="btn y">▶ Odtwórz</span></div></div>` : ""}
        ${(f.bd || []).length ? `<div><h3>Kadry</h3><div class="stills">${f.bd.map((b, i) => `<button data-still="${i}" aria-label="Powiększ kadr ${i + 1}"><img loading="lazy" src="${K.img(b, "s640")}" alt="Kadr ${i + 1}: ${esc(f.t)}"></button>`).join("")}</div></div>` : ""}
        ${f.pal ? `<div><h3>Paleta kadrów</h3><div class="palbar">${f.pal.c.map((c) => `<i style="--c:${c[0]};--s:${c[1]}" title="${c[0]} · ${Math.round(c[1] * 100)}% · ${c[2]}"><span>${Math.round(c[1] * 100)}%</span></i>`).join("")}</div><p class="xs muted mono">Pomiar z ${Math.min((f.bd || []).length, 4)} kadrów: dominuje ${esc(f.pal.dom)} · nasycenie ${Math.round(f.pal.sat * 100)}% · jasność ${Math.round(f.pal.bri * 100)}%</p></div>` : ""}
        ${(f.cast || []).length ? `<div><h3>Obsada</h3><div class="cast">${f.cast.map((c) => `<button data-person="${esc(c.n)}">${esc(c.n)}${c.c ? `<small>${esc(c.c)}</small>` : ""}</button>`).join("")}</div></div>` : ""}
      </div>
      <aside class="stack">
        <h3>Gdzie obejrzeć w Polsce</h3>
        ${f.snapshot ? `<p class="xs mono">Oferty JustWatch PL z ${esc(f.snapshot)}</p>` : ""}
        ${groups.length ? groups.map(([k, a]) => `<div class="offer-g"><h4 style="background:${{ free: "var(--green)", sub: "var(--cyan)", rent: "var(--orange)", buy: "var(--lilac)", cinema: "var(--pink)" }[k]};color:#121212">${K.OFFER_LABEL[k]}</h4>${a.map((o) => `<a class="offer" href="${esc(o.u || "#")}" target="_blank" rel="noopener"><img src="${K.icon(o)}" alt=""><span><b>${esc(o.p)}</b>${o.q ? ` <span class="xs mono">${esc(o.q)}</span>` : ""}${o.to ? `<br><span class="xs">dostępny do ${esc(o.to)}</span>` : ""}</span><span class="pr">${esc(o.pr || "")} ↗</span></a>`).join("")}</div>`).join("") : `<div class="empty small">JustWatch nie wykazuje oferty w Polsce na dzień ${esc((D.generated || "").slice(0, 10))}.</div>`}
        <p class="xs muted mono" style="margin-top:-4px">Źródło ofert: <a href="https://www.justwatch.com${esc(f.jw || "/pl")}" target="_blank" rel="noopener">JustWatch PL</a>, aktualizacja ${esc((D.generated || "").slice(0, 10))}</p>
        <h3>W telewizji</h3>
        ${tv.length ? tv.map((a) => `<div class="offer"><span class="mono"><b>${esc(K.plDate(a.date, { weekday: "short", day: "numeric", month: "short" }))}, ${esc(a.time)}</b><br><span class="xs">${esc(a.channel)}</span></span><span class="pr row" style="gap:4px"><a class="btn sm" href="${esc(a.url)}" target="_blank" rel="noopener">↗</a><button class="btn sm y" data-ics="${esc(a.id + "|" + a.date + "|" + a.time + "|" + a.channel)}">+ Kal.</button></span></div>`).join("") : `<p class="small muted">Brak emisji w ramówkach ${D.tv.channels || ""} stacji do ${esc(D.tv.window_to || "—")}.</p>`}
        <dl class="kv">
          ${(f.dir || []).length ? `<dt>Reżyseria</dt><dd>${f.dir.map((d) => `<button class="tag" data-person="${esc(d)}" style="cursor:pointer">${esc(d)}</button>`).join(" ")}</dd>` : ""}
          ${(f.c || []).length ? `<dt>Kraj</dt><dd>${esc(f.c.map(K.country).join(", "))}</dd>` : ""}
          ${f.date ? `<dt>Premiera</dt><dd>${esc(f.date)}</dd>` : ""}
          ${f.age ? `<dt>Wiek</dt><dd>${esc(f.age)}+</dd>` : ""}
          ${w.oscars ? `<dt>Oscary</dt><dd>${w.oscars} (nominacje: ${w.oscar_noms || "—"})</dd>` : w.oscar_noms ? `<dt>Oscary</dt><dd>0 z ${w.oscar_noms} nominacji</dd>` : ""}
          ${w.budget ? `<dt>Budżet</dt><dd>${Number(w.budget).toLocaleString("pl-PL")} (${esc(w.budgetUnit || "")})</dd>` : ""}
          ${w.locations ? `<dt>Zdjęcia</dt><dd>${esc(w.locations.join(", "))}</dd>` : ""}
          ${w.based_on ? `<dt>Na podstawie</dt><dd>${esc(w.based_on.join(", "))}</dd>` : ""}
          ${w.bw ? `<dt>Obraz</dt><dd>czarno-biały</dd>` : ""}
        </dl>
        <h3>Ten tytuł w ${K.portals(f).length} serwisach</h3>
        <div class="links">${K.portals(f).map((l) => `<a class="tag ${l.cls}" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name)} ↗</a>`).join("")}</div>
        <h3>Podobne w portalu</h3>
        <div class="grid" style="grid-template-columns:repeat(3,1fr);gap:8px">${similarIn(f).map((s) => `<button class="pc" data-film="${s.id}" style="box-shadow:none"><div class="pc-img">${s.p ? `<img loading="lazy" src="${K.poster(s, "s166")}" alt="${esc(s.t)}">` : `<div class="noimg" style="font-size:.7rem">${esc(s.t)}</div>`}</div></button>`).join("")}</div>
      </aside></div>`;
  }
  function similarIn(f) {
    const g = new Set(f.g || []), d = new Set(f.dir || []), c = new Set((f.cast || []).slice(0, 6).map((x) => x.n));
    return K.list.filter((x) => x.id !== f.id).map((x) => ({ x, s: (x.dir || []).filter((n) => d.has(n)).length * 5 + (x.cast || []).slice(0, 6).filter((n) => c.has(n.n)).length * 2 + (x.g || []).filter((n) => g.has(n)).length })).filter((o) => o.s > 1).sort((a, b) => b.s - a.s).slice(0, 6).map((o) => o.x);
  }
  function bindFilm(dlg, f) {
    dlg.onclick = (e) => {
      const t = e.target.closest("button,[data-yt]");
      if (e.target === dlg) return dlg.close();
      if (!t) return;
      if (t.hasAttribute("data-close")) return dlg.close();
      if (t.dataset.st !== undefined) {
        const st = t.dataset.st || null;
        if (st === "watched" && K.seen(f)) { K.unmarkWatched(f.id); K.toast("Cofnięto obejrzenie", undoAct(f)); return openFilm(f.id); }
        if (st === "watched") K.markWatched(f.id);
        else if (K.seen(f) && st !== null) { K.unmarkWatched(f.id); K.setU(f.id, { status: st }, { noUndo: true }); }
        else K.setU(f.id, { status: st });
        K.toast(st ? `Zapisano: ${ST_LABEL[st]}` : "Przywrócono", undoAct(f)); return openFilm(f.id);
      }
      if (t.hasAttribute("data-rewatch")) { K.rewatch(f.id); K.toast("Zapisano kolejny seans — możesz wystawić nową ocenę", undoAct(f)); return openFilm(f.id); }
      if (t.dataset.delview !== undefined) { const v = (K.u(f.id).views || []).slice(); v.splice(+t.dataset.delview, 1); K.setU(f.id, { views: v.length ? v : null }); K.toast("Usunięto seans z historii", undoAct(f)); return openFilm(f.id); }
      if (t.dataset.like) { const v = +t.dataset.like; K.setU(f.id, { liked: K.liked(f) === v ? 0 : v }); return openFilm(f.id); }
      if (t.dataset.still) { lightbox(f, +t.dataset.still); return; }
      if (t.dataset.yt) { t.outerHTML = `<iframe class="yt" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(t.dataset.yt)}?autoplay=1" title="Zwiastun" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`; return; }
      if (t.dataset.person) { dlg.close(); setTimeout(() => (location.hash = "#/osoba?n=" + encodeURIComponent(t.dataset.person)), 0); return; }
      if (t.dataset.film && t.dataset.film !== f.id) { location.hash = "#/film/" + t.dataset.film; return; }
      if (t.dataset.ics) icsOne(t.dataset.ics);
    };
    const note = $("[data-note]", dlg); note && note.addEventListener("change", () => K.setU(f.id, { note: note.value.trim() || null }));
    const dt = $("[data-date]", dlg); dt && dt.addEventListener("change", () => K.setU(f.id, { watchedAt: dt.value || null, noDate: dt.value ? null : 1 }));
    K.R.bind(dlg, f, (r, statusChanged) => { if (statusChanged) { openFilm(f.id); const rg = $(".rw-range", dlg); rg && rg.focus(); } });
    if (dlg._keys) dlg._keys();
    const off = K.R.digitKeys(f, () => dlg, (r, statusChanged) => openFilm(f.id));
    const wk = (e) => { if (!dlg.open) return; if (e.key.toLowerCase() === "w" && !/input|textarea|select/i.test(document.activeElement.tagName) && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); const was = K.seen(f); K.toggleWatched(f.id); K.toast(was ? "Cofnięto obejrzenie" : "Obejrzane ✓", undoAct(f)); openFilm(f.id); } };
    document.addEventListener("keydown", wk);
    dlg._keys = () => { off(); document.removeEventListener("keydown", wk); dlg._keys = null; };
  }
  const undoAct = (f) => ({ label: "Cofnij", run: () => { K.undo(); const d = $("#sheet"); if (d && d.open) openFilm(f.id); else K.rerender(); } });
  function lightbox(f, i) {
    const lb = document.createElement("div"); lb.className = "lightbox"; lb.setAttribute("role", "dialog");
    const show = () => (lb.innerHTML = `<img src="${K.img(f.bd[i], "s1440")}" alt="Kadr: ${esc(f.t)}">`);
    show(); lb.onclick = () => lb.remove();
    const key = (e) => { if (e.key === "ArrowRight") { i = (i + 1) % f.bd.length; show(); } else if (e.key === "ArrowLeft") { i = (i - 1 + f.bd.length) % f.bd.length; show(); } else if (e.key === "Escape") { lb.remove(); } if (!lb.isConnected) document.removeEventListener("keydown", key, true); };
    document.addEventListener("keydown", key, true);
    ($("#sheet") || document.body).appendChild(lb);
  }
  function icsOne(s) { const [id, date, time, ...ch] = s.split("|"); K.download(`kinoman-${date}.ics`, K.ics([{ id, date, time, channel: ch.join("|"), url: (D.tv.airings.find((a) => a.id === id && a.date === date && a.time === time) || {}).url || "" }]), "text/calendar"); }

  /* ---------- RANKINGI ---------- */
  function viewRank(params) {
    const q = params.get("q") || "";
    const opts = { countWatchlist: K.state.prefs.countWatchlist !== false };
    const dirs = K.rankPeople("dir", opts), acts = K.rankPeople("act", { ...opts, min: 2 });
    const rated = K.list.filter((f) => K.status(f) === "watched");
    const block = (title, arr, kind) => {
      const max = Math.max(1, ...arr.map((e) => e.score));
      return `<div class="card"><div class="pad" style="border-bottom:var(--bw) solid var(--ink);background:${kind === "dir" ? "var(--pink)" : "var(--cyan)"};color:#121212"><h2>${title}</h2></div>
      ${arr.slice(0, 25).map((e, i) => `<div class="rank" ${K.norm(e.n) === K.norm(q) ? 'style="outline:4px solid var(--blue);outline-offset:-4px"' : ""}><div class="pos">${i + 1}</div><div class="ph" style="background:${["var(--yellow)", "var(--lilac)", "var(--green)", "var(--orange)", "var(--cyan)"][i % 5]};color:#121212">${esc(e.n.split(" ").map((x) => x[0]).join("").slice(0, 2))}</div>
        <div><a href="#/osoba?n=${encodeURIComponent(e.n)}" style="font-weight:700">${esc(e.n)}</a><div class="xs mono muted">${e.films.length} tyt. · ${e.films.map((x) => x.why).filter((v, j, a) => a.indexOf(v) === j).join(", ")}</div><div class="bar"><i style="width:${Math.max(4, (e.score / max) * 100)}%"></i></div>
        <div class="mini">${e.films.map((x) => K.films[x.id]).filter((f) => f.p).slice(0, 8).map((f) => `<img loading="lazy" src="${K.poster(f, "s166")}" alt="${esc(f.t)}" title="${esc(f.t)}" data-film="${f.id}">`).join("")}</div></div>
        <div class="mono" style="font-weight:800;font-size:1.2rem">${e.score > 0 ? "+" : ""}${String(e.score).replace(".", ",")}</div></div>`).join("") || `<div class="pad empty">Za mało danych.</div>`}</div>`;
    };
    const genres = {}; const decades = {};
    K.list.filter((f) => ["watched", "want"].includes(K.status(f))).forEach((f) => { (f.g || []).forEach((g) => (genres[g] = (genres[g] || 0) + 1)); if (f.y) { const d = Math.floor(f.y / 10) * 10; decades[d] = (decades[d] || 0) + 1; } });
    const bars = (obj, c) => { const e = Object.entries(obj).sort((a, b) => b[1] - a[1]); const m = Math.max(...e.map((x) => x[1])); return `<div class="barchart">${e.slice(0, 12).map(([k, v]) => `<div class="br"><span>${esc(k)}</span><i style="width:${(v / m) * 100}%;--c:${c}"></i><span class="mono">${v}</span></div>`).join("")}</div>`; };
    main().innerHTML = `<div class="wrap"><section>
      <div class="sec-head"><h1>Rankingi twórców</h1><p class="small">Ranking liczy się na bieżąco z Twoich danych: ocena obejrzanego filmu daje <b>(ocena − 50) / 10</b> pkt (100 → +5, 50 → 0, 10 → −4), „podobał się” +3, „nie podobał się” −3, sam seans +1, „w trakcie” +1, porzucenie −2, a pozycja na liście „chcę obejrzeć” +1. W rankingu aktorów liczy się 6 pierwszych nazwisk z obsady i co najmniej dwa tytuły.</p></div>
      <div class="row" style="margin-bottom:16px"><button class="chip" data-cw aria-pressed="${opts.countWatchlist}">Uwzględniaj listę „chcę obejrzeć”</button><span class="tag">${rated.length} obejrzanych · ${K.list.filter((f) => K.rating(f)).length} ocenionych</span>${rated.length < 5 ? `<span class="tag o">Oceń więcej filmów — ranking będzie trafniejszy</span>` : ""}</div>
      <div class="grid g-2">${block("Reżyserzy", dirs, "dir")}${block("Aktorzy", acts, "act")}</div>
    </section>
    <section><div class="sec-head"><h2>Dziennik seansów</h2><p class="small muted">${rated.length} obejrzanych · ${Math.round(rated.reduce((s, f) => s + (f.rt || 0), 0) / 60)} h · średnia ocena ${(() => { const r = rated.map(K.rating).filter(Boolean); return r.length ? (r.reduce((a, b) => a + b, 0) / r.length).toFixed(1) : "—"; })()}</p></div>
      ${rated.length ? `<div class="card scroll-x"><table class="table"><thead><tr><th>Data</th><th>Tytuł</th><th>Ocena</th><th>Notatka</th></tr></thead><tbody>${rated.slice().sort((a, b) => String(K.u(b.id).watchedAt || "").localeCompare(String(K.u(a.id).watchedAt || ""))).map((f) => `<tr><td class="mono">${esc(K.u(f.id).watchedAt || "—")}</td><td><button class="tag" data-film="${f.id}" style="cursor:pointer">${esc(f.t)}</button> <span class="xs muted">${f.y || ""}</span></td><td class="mono">${K.rating(f) ? K.R.badge(K.rating(f)) : K.liked(f) === 1 ? "👍" : K.liked(f) === -1 ? "👎" : "—"}</td><td class="small">${esc(K.u(f.id).note || (f.seed && f.seed.note) || "")}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">Jeszcze nic. Oznacz pierwszy film jako obejrzany.</div>`}
    </section>
    <section><div class="sec-head"><h2>Twój profil gustu</h2><p class="small muted">Obejrzane i chcę obejrzeć</p></div>
      <div class="grid g-2"><div class="card pad"><h3 style="margin-bottom:12px">Gatunki</h3>${bars(genres, "var(--pink)")}</div><div class="card pad"><h3 style="margin-bottom:12px">Dekady</h3>${bars(Object.fromEntries(Object.entries(decades).map(([k, v]) => [k + "s", v])), "var(--blue)")}</div></div>
    </section></div>`;
    $("[data-cw]").onclick = () => { K.state.prefs.countWatchlist = !(K.state.prefs.countWatchlist !== false); K.save(); viewRank(params); };
    if (q) setTimeout(() => { const el = $$(".rank").find((r) => r.style.outline); el && el.scrollIntoView({ block: "center" }); }, 50);
  }

  /* ---------- OSOBA ---------- */
  function viewPerson(params) {
    const n = params.get("n") || "";
    const dir = K.list.filter((f) => (f.dir || []).includes(n)), act = K.list.filter((f) => (f.cast || []).some((c) => c.n === n));
    const rd = K.rankPeople("dir").findIndex((e) => e.n === n), ra = K.rankPeople("act").findIndex((e) => e.n === n);
    const p = Object.values(D.people || {}).find((x) => x.name === n || x.pl === n);
    const q = encodeURIComponent(n);
    const role = (f) => ((f.cast || []).find((c) => c.n === n) || {}).c;
    main().innerHTML = `<div class="wrap"><section>
      <div class="sec-head"><div><p class="mono xs">${dir.length ? "reżyseria" : ""}${dir.length && act.length ? " · " : ""}${act.length ? "obsada" : ""}</p><h1>${esc(n)}</h1></div>
        <div class="row" style="gap:6px">${rd >= 0 ? `<span class="tag p">#${rd + 1} wśród reżyserów</span>` : ""}${ra >= 0 ? `<span class="tag b">#${ra + 1} wśród aktorów</span>` : ""}${(() => { const all = [...new Set([...dir, ...act])]; const seen = all.filter(K.seen), st = K.ratingStats(seen.map(K.rating)); return all.length ? `<span class="tag g">obejrzane ${seen.length}/${all.length}</span>${st.n ? `<span class="tag y">Twoja średnia ${K.R.num(st.mean)} (${st.n})</span>` : ""}` : ""; })()}</div></div>
      ${p ? `<p class="mono small">${p.birth ? "ur. " + esc(p.birth.slice(0, 10)) : ""}${p.death ? " · zm. " + esc(p.death.slice(0, 10)) : ""} · <a href="https://www.wikidata.org/wiki/${esc(p.qid)}" target="_blank" rel="noopener">Wikidata ↗</a></p>` : ""}
      <div class="links" style="margin-bottom:22px">${p && p.fw ? `<a class="tag y" href="https://www.filmweb.pl/person/x-${esc(p.fw)}" target="_blank" rel="noopener">Filmweb ↗</a>` : `<a class="tag y" href="https://www.filmweb.pl/search#/?query=${q}" target="_blank" rel="noopener">Filmweb ↗</a>`}<a class="tag" href="https://www.imdb.com/find/?q=${q}&s=nm" target="_blank" rel="noopener">IMDb ↗</a><a class="tag g" href="https://letterboxd.com/search/cast-crew/${q}/" target="_blank" rel="noopener">Letterboxd ↗</a><a class="tag" href="https://pl.wikipedia.org/w/index.php?search=${q}" target="_blank" rel="noopener">Wikipedia ↗</a></div>
      ${dir.length ? `<h2 style="margin-bottom:14px">Reżyseria (${dir.length})</h2><div class="grid g-posters">${dir.sort((a, b) => (a.y || 0) - (b.y || 0)).map((f) => card(f)).join("")}</div>` : ""}
      ${act.length ? `<h2 style="margin:28px 0 14px">Role (${act.length})</h2><div class="grid g-posters">${act.sort((a, b) => (a.y || 0) - (b.y || 0)).map((f) => card(f) + "").map((h, i) => h.replace('<div class="pc-m">', `<div class="pc-m">${role(act[i]) ? "jako " + esc(role(act[i])) + " · " : ""}`)).join("")}</div>` : ""}
      ${!dir.length && !act.length ? `<div class="empty">Brak tytułów tej osoby w portalu.</div>` : ""}
    </section></div>`;
  }

  /* ---------- TV ---------- */
  function viewTV() {
    const air = (D.tv.airings || []).filter((a) => a.date >= K.todayISO());
    const onlyMine = K.state.prefs.tvMine !== false;
    const L = air.filter((a) => !onlyMine || ["want", "rec", "watched"].includes(K.status(K.films[a.id])) && K.status(K.films[a.id]) !== "watched");
    const byDay = {}; L.forEach((a) => (byDay[a.date] ||= []).push(a));
    main().innerHTML = `<div class="wrap"><section>
      <div class="sec-head"><h1>Program TV</h1><p class="small">${D.tv.channels || 0} stacji filmowych, serialowych i dokumentalnych z <a href="https://www.teleman.pl" target="_blank" rel="noopener">Telemana</a>. Sprawdzono ${(D.tv.broadcasts_scanned || 0).toLocaleString("pl-PL")} emisji do ${esc(D.tv.window_to || "—")}. Stacje publikują ramówki z około dwutygodniowym wyprzedzeniem, a codzienna aktualizacja przesuwa to okno. Film jest dopasowany tylko przy zgodnym tytule i roku produkcji (±1).</p></div>
      <div class="row" style="margin-bottom:18px"><button class="chip" data-tvmine aria-pressed="${onlyMine}">Ukryj obejrzane</button><button class="btn y" data-icsall ${L.length ? "" : "disabled"}>Wszystkie do Kalendarza (.ics)</button><span class="tag">${L.length} emisji</span></div>
      ${Object.keys(byDay).length ? Object.entries(byDay).map(([d, a]) => `<div class="tvday"><h3>${esc(K.plDate(d))}</h3>${a.map(tvRow).join("")}</div>`).join("") : `<div class="empty">Brak emisji pasujących do Twoich list w dostępnych ramówkach.</div>`}
    </section></div>`;
    $("[data-tvmine]").onclick = () => { K.state.prefs.tvMine = !onlyMine; K.save(); viewTV(); };
    $("[data-icsall]").onclick = () => K.download("kinoman-tv.ics", K.ics(L), "text/calendar");
  }

  /* ---------- PLATFORMY ---------- */
  function viewPlat() {
    const mine = K.myPlat();
    const want = K.list.filter((f) => K.status(f) === "want"), rec = K.list.filter((f) => K.status(f) === "rec");
    const P = Object.values(K.platforms).map((p) => ({ ...p, w: want.filter((f) => (f.of || []).some((o) => o.t === p.t && (o.k === "sub" || o.k === "free"))).length, r: rec.filter((f) => (f.of || []).some((o) => o.t === p.t && (o.k === "sub" || o.k === "free"))).length })).filter((p) => p.n.sub || p.n.free).sort((a, b) => b.w - a.w || b.r - a.r);
    // greedy set cover for watchlist
    const left = new Set(want.filter((f) => K.availableTo(f).length).map((f) => f.id)); const combo = [];
    while (left.size && combo.length < 4) { let best = null, bn = 0; P.forEach((p) => { if (combo.includes(p)) return; const n = [...left].filter((id) => (K.films[id].of || []).some((o) => o.t === p.t && (o.k === "sub" || o.k === "free"))).length; if (n > bn) { bn = n; best = p; } }); if (!best) break; combo.push({ ...best, gain: bn }); [...left].forEach((id) => (K.films[id].of || []).some((o) => o.t === best.t && (o.k === "sub" || o.k === "free")) && left.delete(id)); }
    const STATIC = [["Netflix", "https://www.netflix.com/pl/"], ["HBO Max", "https://www.hbomax.com/pl/pl"], ["Disney+", "https://www.disneyplus.com/pl-pl"], ["Prime Video", "https://www.primevideo.com"], ["Apple TV+", "https://tv.apple.com/pl"], ["SkyShowtime", "https://www.skyshowtime.com/pl"], ["CANAL+ online", "https://www.canalplus.com/pl/"], ["Polsat Box Go", "https://polsatboxgo.pl"], ["Player", "https://player.pl"], ["TVP VOD", "https://vod.tvp.pl"], ["CDA Premium", "https://www.cda.pl/premium"], ["MUBI", "https://mubi.com/pl"], ["Cinobo", "https://cinobo.com/pl"], ["Nowe Horyzonty VOD", "https://www.nhvod.pl"], ["FilmBox+", "https://www.filmboxplus.com"], ["Ninateka (za darmo)", "https://ninateka.pl"], ["Rakuten TV", "https://www.rakuten.tv/pl"], ["Pilot WP", "https://pilot.wp.pl"], ["Apple TV (sklep)", "https://tv.apple.com/pl"], ["Google TV", "https://play.google.com/store/movies"], ["Premiery CANAL+", "https://www.canalplus.com/pl/"], ["Kino Polska Online", "https://www.kinopolska.pl"], ["Megogo", "https://megogo.net/pl"], ["Viaplay", "https://viaplay.pl"]];
    main().innerHTML = `<div class="wrap"><section>
      <div class="sec-head"><h1>Platformy</h1><p class="small">Zaznacz platformy, które masz. Portal zaznaczy, co możesz obejrzeć od razu, i dopasuje do nich polecajkę dnia.</p></div>
      <div class="row" style="gap:6px;margin-bottom:22px">${P.map((p) => `<button class="chip" data-myplat="${esc(p.t)}" aria-pressed="${mine.has(p.t)}"><img src="${K.icon(p)}" alt="">${esc(p.p)}</button>`).join("")}</div>
      <div class="grid g-2">
        <div class="card"><div class="pad" style="background:var(--green);color:#121212;border-bottom:var(--bw) solid var(--ink)"><h2>Kalkulator abonamentów</h2><p class="small" style="margin:6px 0 0">Najmniejszy zestaw abonamentów, który pokrywa najwięcej filmów z Twojej listy „chcę obejrzeć” (algorytm zachłanny).</p></div>
          <div class="pad stack">${combo.map((p, i) => `<div class="row"><span class="pos mono" style="font-weight:800;font-size:1.4rem">${i + 1}.</span><img src="${K.icon(p)}" alt="" style="width:36px;border:2px solid var(--ink);border-radius:6px"><b>${esc(p.p)}</b><span class="tag y">+${p.gain} tytułów</span></div>`).join("") || "<p>Brak danych.</p>"}
          <p class="xs muted">Łącznie: ${combo.reduce((s, p) => s + p.gain, 0)} z ${want.length} tytułów. Pozostałe są tylko do wypożyczenia lub zakupu albo nie ma ich w polskim VOD.</p></div></div>
        <div class="card scroll-x"><table class="table"><thead><tr><th>Platforma (abonament / za darmo)</th><th>Chcę obejrzeć</th><th>Polecane</th></tr></thead><tbody>${P.slice(0, 22).map((p) => `<tr><td><span class="row" style="gap:8px"><img src="${K.icon(p)}" alt="" style="width:22px;border-radius:4px">${esc(p.p)}</span></td><td class="mono">${p.w}</td><td class="mono">${p.r}</td></tr>`).join("")}</tbody></table></div>
      </div></section>
      <section><div class="sec-head"><h2>Polskie serwisy</h2><p class="small muted">Ofertę wszystkich serwisów sprawdzam przez JustWatch PL. Tutaj są bezpośrednie linki.</p></div>
        <div class="links">${STATIC.map(([n, u], i) => `<a class="tag ${["y", "p", "g", "b", "o", "l"][i % 6]}" style="padding:8px 10px" href="${u}" target="_blank" rel="noopener">${n} ↗</a>`).join("")}</div></section></div>`;
    main().onclick = (e) => { const t = e.target.closest("[data-myplat]"); if (!t) return; const s = new Set(K.state.platforms); s.has(t.dataset.myplat) ? s.delete(t.dataset.myplat) : s.add(t.dataset.myplat); K.state.platforms = [...s]; K.save(); viewPlat(); };
  }

  /* ---------- DANE ---------- */
  function viewData() {
    const c = K.sync.cfg();
    const n = Object.values(K.state.films).filter((u) => !u.cleared).length;
    main().innerHTML = `<div class="wrap"><section>
      <div class="sec-head"><h1>Dane i ustawienia</h1><p class="small">Twoje oceny i statusy są zapisywane w pamięci tej przeglądarki, więc nie potrzebujesz konta ani AI. Opcjonalnie możesz zapisywać je w swoim repozytorium GitHub.</p></div>
      <div class="grid g-2">
        <div class="card pad stack"><h3>Kopia zapasowa</h3><p class="small">${n} tytułów z Twoimi danymi. Ostatnia zmiana: ${esc(K.state.updated || "—")}</p>
          <div class="row"><button class="btn y" data-exp>Eksportuj JSON</button><label class="btn">Importuj JSON<input type="file" accept="application/json" data-imp hidden></label><button class="btn p" data-reset>Wyczyść dane</button></div>
          <p class="f" style="margin-top:12px">Letterboxd</p>
          <div class="row"><button class="btn g" data-lbx>Eksport do Letterboxd (CSV)</button><label class="btn">Import z Letterboxd (diary/ratings.csv)<input type="file" accept=".csv,text/csv" data-lbi hidden></label></div>
          <p class="xs muted">Import rozpoznaje tytuły z portalu po tytule i roku (±1). Pozostałe trafiają do kolejki, którą nocna aktualizacja dopasuje w JustWatch (wymaga synchronizacji z GitHubem). W kolejce: ${(K.state.additions || []).length}.</p>
          <p class="f" style="margin-top:12px">Motyw</p><div class="seg">${[["auto", "Auto"], ["light", "Jasny"], ["dark", "Ciemny"]].map(([v, l]) => `<button data-theme="${v}" aria-pressed="${K.state.prefs.theme === v}">${l}</button>`).join("")}</div></div>
        <div class="card pad stack"><h3>Synchronizacja z GitHubem (opcjonalnie)</h3><p class="small">Utwórz na GitHubie token typu fine-grained z uprawnieniem <span class="mono">Contents: read and write</span>, ograniczony tylko do repozytorium Kinoman. Token zostaje wyłącznie w tej przeglądarce. Plik <span class="mono">user/state.json</span> uwzględni potem nocna aktualizacja danych, np. przy przeliczaniu rekomendacji z Twoich ocen.</p>
          <label class="f" for="ghrepo">Repozytorium (właściciel/nazwa)</label><input id="ghrepo" type="text" value="${esc(c.repo || "")}" placeholder="login/kinoman">
          <label class="f" for="ghtok">Token</label><input id="ghtok" type="password" value="${esc(c.token || "")}" autocomplete="off">
          <label class="small row" style="gap:6px"><input type="checkbox" id="ghauto" ${c.auto ? "checked" : ""}> wysyłaj zmiany automatycznie</label>
          <div class="row"><button class="btn b" data-ghsave>Zapisz</button><button class="btn" data-ghpush>Wyślij teraz</button><button class="btn" data-ghpull>Pobierz z GitHuba</button></div></div>
      </div></section>
      <section><div class="sec-head"><h2>Skąd są dane</h2></div>
        <div class="grid g-3">
          ${[["Lista do obejrzenia", "134 tytuły z opisów zapisanych postów na Instagramie (eksport z 9.11.2026) oraz z odcinka Lekko Stronniczego „Co słychać w kinie?”. Niejednoznaczne tytuły czekają w zakładce „Do potwierdzenia”.", "var(--yellow)"],
             ["Metadane, oferty, kadry", "JustWatch PL (GraphQL): polskie tytuły, opisy, obsada, reżyserzy, plakaty, kadry i oferty wszystkich polskich serwisów z cenami i datami wygaśnięcia.", "var(--cyan)"],
             ["Identyfikatory portali", "Wikidata (CC0): Filmweb, Letterboxd, Rotten Tomatoes, Metacritic, MUBI, FilmAffinity, AlloCiné, Kinopoisk, Douban, Trakt i inne, a także Oscary, budżety i plenery.", "var(--pink)"],
             ["Rekomendacje", "Algorytm bez AI: ci sami reżyserzy co na Twojej liście (IMDb title.crew), wskazania „podobne” z JustWatch, próg jakości IMDb ≥ 6,8 i limit 4 filmów na reżysera. Docelowo 2 × liczba tytułów z listy.", "var(--lilac)"],
             ["Program TV", "Teleman: ramówki stacji filmowych, serialowych i dokumentalnych. Dopasowanie po tytule i roku.", "var(--green)"],
             ["Kolory i quizy", "Palety zmierzone z kadrów algorytmem median-cut w Pillow. Pytania quizowe powstają wyłącznie z powyższych danych.", "var(--orange)"]].map(([h, p, bg]) => `<div class="card pad" style="background:${bg};color:#121212"><h3>${h}</h3><p class="small" style="margin:8px 0 0">${p}</p></div>`).join("")}
        </div>
        <p class="small mono" style="margin-top:16px">Dane: ${esc(D.generated || "")} UTC · filmów: ${K.list.length} · ciekawostek: ${(D.trivia || []).length} · emisji TV: ${(D.tv.airings || []).length}</p></section></div>`;
    main().onclick = async (e) => {
      const t = e.target.closest("button"); if (!t) return;
      if (t.hasAttribute("data-lbx")) {
        const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
        const rows = K.list.filter((f) => K.status(f) === "watched" && f.type === "MOVIE").map((f) => { const u = K.u(f.id); const r = K.rating(f); return [q(f.o || f.t), f.y || "", f.imdb || "", r ? Math.max(1, Math.round(r / 10)) : "", u.watchedAt || "", q(u.note || "")].join(","); });
        K.download(`kinoman-letterboxd-${K.todayISO()}.csv`, "Title,Year,imdbID,Rating10,WatchedDate,Review\n" + rows.join("\n"), "text/csv");
      }
      if (t.hasAttribute("data-exp")) K.download(`kinoman-${K.todayISO()}.json`, JSON.stringify(K.state, null, 1));
      if (t.hasAttribute("data-reset") && confirmInline(t, "Na pewno? Kliknij ponownie")) { KStore.del("kinoman.v1"); KStore.del("kinoman.monthly.v1"); location.reload(); }
      if (t.dataset.theme) { K.state.prefs.theme = t.dataset.theme; K.save(); applyTheme(); viewData(); }
      if (t.hasAttribute("data-ghsave")) { K.sync.setCfg({ repo: $("#ghrepo").value.trim(), token: $("#ghtok").value.trim(), auto: $("#ghauto").checked }); K.toast("Zapisano konfigurację"); }
      if (t.hasAttribute("data-ghpush")) { try { await K.sync.push(); K.toast("Wysłano do GitHuba"); } catch (err) { K.toast("Błąd: " + err.message); } }
      if (t.hasAttribute("data-ghpull")) { try { const s = await K.sync.pull(); if (s) { K.state = K.mergeStates(K.state, s); K.save(); K.toast("Pobrano i scalono z GitHubem (nowsza zmiana wygrywa)"); } else K.toast("Brak pliku w repozytorium"); } catch (err) { K.toast("Błąd: " + err.message); } }
    };
    $("[data-lbi]").onchange = async (e) => {
      const txt = await e.target.files[0].text(); const rows = parseCSV(txt); const head = rows.shift().map((h) => h.trim().toLowerCase());
      const ix = (n) => head.indexOf(n); const iN = ix("name") >= 0 ? ix("name") : ix("title"), iY = ix("year"), iR = ix("rating"), iD = ix("watched date") >= 0 ? ix("watched date") : ix("date");
      let hit = 0, queued = 0; const idx = {};
      K.list.forEach((f) => [f.t, f.o].forEach((t) => (idx[K.norm(t)] ||= []).push(f)));
      rows.forEach((r) => {
        if (!r[iN]) return; const y = +r[iY]; const rating = r[iR] ? K.clampRating(parseFloat(r[iR].replace(",", ".")) * 20) : null; const date = r[iD] || null;
        const f = (idx[K.norm(r[iN])] || []).find((x) => !y || !x.y || Math.abs(x.y - y) <= 1);
        if (f) { K.state.films[f.id] = Object.assign({}, K.state.films[f.id], { status: "watched", watchedAt: date || K.u(f.id).watchedAt || undefined, rating: rating || K.u(f.id).rating, ts: Date.now() }); hit++; }
        else if (!(K.state.additions || []).some((a) => a.title === r[iN] && a.year === y)) { (K.state.additions ||= []).push({ title: r[iN], year: y || null, rating, watchedAt: date, source: "letterboxd", ts: Date.now() }); queued++; }
      });
      K.save(); K.toast(`Rozpoznano ${hit}, w kolejce ${queued}`); viewData();
    };
    $("[data-imp]").onchange = async (e) => { try { const s = JSON.parse(await e.target.files[0].text()); if (!s.films) throw new Error(); K.state = K.mergeStates(K.state, s); K.save(); K.toast("Zaimportowano i scalono (oceny 1–10 z dawnych kopii przeliczono na 1–100)"); viewData(); } catch (err) { K.toast("Niepoprawny plik"); } };
  }
  function parseCSV(t) { const out = []; let row = [], cur = "", q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ",") { row.push(cur); cur = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cur); out.push(row); row = []; cur = ""; } else cur += c; } if (cur || row.length) { row.push(cur); out.push(row); } return out.filter((r) => r.some((x) => x)); }
  function confirmInline(btn, msg) { if (btn.dataset.armed) return true; btn.dataset.armed = 1; btn.textContent = msg; setTimeout(() => { delete btn.dataset.armed; btn.textContent = "Wyczyść dane"; }, 3000); return false; }

  /* ---------- router ---------- */
  const ROUTES = { "": viewStart, start: viewStart, filmy: viewFilms, rankingi: viewRank, osoba: viewPerson, oceny: (p) => K.R.view(main(), p), tv: viewTV, platformy: viewPlat, quiz: () => window.Quiz && Quiz.view(main()), dane: viewData };
  let lastRoute = null;
  function route() {
    const h = location.hash.replace(/^#\/?/, "");
    const [path, qs] = h.split("?");
    const params = new URLSearchParams(qs || "");
    if (path.startsWith("film/")) { if (!lastRoute) { render("start", params); } openFilm(path.slice(5)); return; }
    const dlg = $("#sheet"); if (dlg && dlg.open) dlg.close();
    render(path, params);
  }
  function render(path, params) {
    const name = path && ROUTES[path] ? path : "start";
    if (lastRoute === name + (params + "") && name !== "quiz") return;
    lastRoute = name + (params + "");
    main().onclick = null;
    const fresh = main().cloneNode(false); main().replaceWith(fresh);
    (ROUTES[name] || viewStart)(params);
    $$("nav.tabs a").forEach((a) => a.setAttribute("aria-current", a.getAttribute("href") === "#/" + (name === "start" ? "" : name) ? "page" : "false"));
    window.scrollTo(0, 0);
    document.title = (name === "start" ? "" : String(name).charAt(0).toUpperCase() + name.slice(1) + " · ") + "Kinoman";
  }
  K.rerender = () => { const l = lastRoute; lastRoute = null; const h = location.hash.replace(/^#\/?/, "").split("?"); if (!h[0].startsWith("film/")) render(h[0], new URLSearchParams(h[1] || "")); else lastRoute = l; };

  document.addEventListener("click", (e) => {
    const slide = e.target.closest("#monthly [data-slide]");
    if (slide) {
      const rail = $("#monthly-films");
      rail.scrollBy({ left: Number(slide.dataset.slide) * rail.clientWidth * 0.9, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      return;
    }
    const nav = e.target.closest("nav.tabs a, a.logo");
    if (nav && nav.getAttribute("href") === (location.hash || "#/")) { e.preventDefault(); K.rerender(); return; }
    const q = e.target.closest("[data-qw]");
    if (q) { e.preventDefault(); const film = K.films[q.dataset.qw]; const now = K.toggleWatched(film.id); K.toast(now ? `„${film.t}”: obejrzane ✓` : `„${film.t}”: cofnięto obejrzenie`, now ? { label: "Oceń", run: () => (location.hash = "#/film/" + film.id) } : { label: "Cofnij", run: () => { K.undo(); refreshCards(); } }); refreshCards(); return; }
    const f = e.target.closest("[data-film]");
    if (f && !e.target.closest("#sheet") && K.onCardClick && f.classList.contains("pc") && K.onCardClick(f.dataset.film)) { e.preventDefault(); return; }
    if (f && !e.target.closest("#sheet")) { e.preventDefault(); location.hash = "#/film/" + f.dataset.film; return; }
    const i = e.target.closest("[data-ics]"); if (i && !e.target.closest("#sheet")) icsOne(i.dataset.ics);
  });
  /* resilient images: one delayed retry, then a typographic placeholder */
  document.addEventListener("error", (e) => {
    const im = e.target; if (!(im instanceof HTMLImageElement) || !im.src.includes("justwatch")) return;
    if (!im.dataset.retry) { im.dataset.retry = 1; const src = im.src; setTimeout(() => { im.src = src.replace(/\/s(166|276)\//, "/s332/") + (src.includes("?") ? "" : "?r=1"); }, 1200 + Math.random() * 1500); return; }
    im.style.visibility = "hidden"; const box = im.parentElement; if (box) box.style.background = "repeating-linear-gradient(45deg, var(--yellow) 0 10px, var(--paper-2) 10px 20px)";
  }, true);
  document.addEventListener("kinoman:state", () => { const dlg = $("#sheet"); if (!dlg || !dlg.open) return; });
  window.addEventListener("hashchange", () => { $$(".toast").forEach((t) => t.remove()); route(); const dlg = $("#sheet"); if (dlg && !dlg.open) K.rerender(); });

  /* redraw every visible poster in place (keeps scroll position, filters and focus) */
  function refreshCards() {
    $$(".pcw").forEach((w) => { const pc = w.querySelector(".pc"); const f = pc && K.films[pc.dataset.film]; if (!f) return; const noSticker = w.hasAttribute("data-ns"); const focus = document.activeElement && w.contains(document.activeElement) ? document.activeElement.className : null; const tmp = document.createElement("div"); tmp.innerHTML = card(f, { noSticker }); const n = tmp.firstElementChild; w.replaceWith(n); if (focus) { const el = n.querySelector("." + focus.split(" ")[0]); el && el.focus(); } });
  }
  K.refreshCards = refreshCards;
  function ticker() {
    const r = K.rng("tick" + K.dayKey());
    const items = K.shuffle(D.trivia || [], r).slice(0, 14).map((t) => `<span>${esc(t.x)}</span>`).join("");
    $("#ticker").innerHTML = `<div class="ticker-track">${items}${items}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    applyTheme(); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
    ticker(); route();
    if (!KStore.persistent) { const b = document.createElement("div"); b.className = "note warn wrap"; b.style.cssText = "margin-top:12px"; b.innerHTML = "To podgląd: oceny i statusy działają do zamknięcia karty. Trwały zapis jest w wersji z GitHuba. Możesz też użyć eksportu JSON w zakładce Dane."; document.querySelector("header.top").after(b); }
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
    $("#themeBtn").onclick = () => { K.state.prefs.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; K.save(); applyTheme(); };
    $("#randBtn").onclick = () => { const L = K.list.filter((f) => ["want", "rec"].includes(K.status(f))); location.hash = "#/film/" + K.pick(L).id; };
    document.addEventListener("keydown", (e) => { if (e.key === "/" && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); location.hash = "#/filmy"; setTimeout(() => $("#q") && $("#q").focus(), 50); } });
  });
})();
