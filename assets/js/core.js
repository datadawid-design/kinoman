/* KINOMAN core: data access, user state, helpers. No dependencies, works on file:// */
(function () {
  "use strict";
  const D = window.KINOMAN || { films: {}, unresolved: [], tv: { airings: [] }, trivia: [], people: {} };
  const LS_KEY = "kinoman.v1";
  const IMG = "https://images.justwatch.com";

  const K = (window.K = {});
  K.D = D;
  K.films = D.films;
  K.list = Object.values(D.films);

  /* ---------- helpers ---------- */
  K.$ = (s, r = document) => r.querySelector(s);
  K.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  K.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  K.img = (path, prof = "s332", fmt = "webp") => (path ? IMG + path.replace("{profile}", prof).replace("{format}", fmt) : "");
  K.poster = (f, prof = "s332") => (f && f.p ? K.img(f.p, prof) : "");
  K.backdrop = (f, i = 0, prof = "s1440") => (f && f.bd && f.bd.length ? K.img(f.bd[i % f.bd.length], prof) : "");
  K.icon = (o) => IMG + o.i;
  K.fmtRuntime = (m) => (m ? (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`) : "");
  K.norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/[^a-z0-9]+/g, " ").trim();
  K.todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  K.dayKey = () => K.todayISO().replace(/-/g, "");
  K.hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  K.rng = (seed) => { let a = K.hash(seed); return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  K.shuffle = (arr, r = Math.random) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  K.pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
  K.plDate = (iso, opts = { weekday: "long", day: "numeric", month: "long" }) => new Date(iso + "T12:00:00").toLocaleDateString("pl-PL", opts);
  K.toast = (msg) => { const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); };
  K.COUNTRY = { US: "USA", GB: "Wielka Brytania", PL: "Polska", FR: "Francja", DE: "Niemcy", IT: "Włochy", ES: "Hiszpania", KR: "Korea Płd.", JP: "Japonia", CA: "Kanada", AU: "Australia", IE: "Irlandia", DK: "Dania", SE: "Szwecja", NO: "Norwegia", HK: "Hongkong", CN: "Chiny", TW: "Tajwan", RU: "Rosja", SU: "ZSRR", BE: "Belgia", NL: "Holandia", AT: "Austria", CH: "Szwajcaria", MX: "Meksyk", BR: "Brazylia", AR: "Argentyna", CO: "Kolumbia", IS: "Islandia", NZ: "Nowa Zelandia", IN: "Indie", IR: "Iran", HU: "Węgry", CZ: "Czechy", FI: "Finlandia", GR: "Grecja", TR: "Turcja", PT: "Portugalia", ZA: "RPA", IL: "Izrael", LU: "Luksemburg", VE: "Wenezuela", TH: "Tajlandia", UA: "Ukraina", RO: "Rumunia", XC: "Czechosłowacja", CS: "Czechosłowacja", YU: "Jugosławia", MA: "Maroko", TN: "Tunezja", EG: "Egipt", LB: "Liban", QA: "Katar", BG: "Bułgaria", HR: "Chorwacja", RS: "Serbia", SG: "Singapur", MY: "Malezja", PH: "Filipiny", ID: "Indonezja", CL: "Chile", PE: "Peru", CU: "Kuba" };
  K.country = (c) => K.COUNTRY[c] || c;
  K.OFFER_LABEL = { free: "Za darmo", sub: "Abonament", rent: "Wypożyczenie", buy: "Zakup", cinema: "Kino" };

  /* ---------- user state ---------- */
  const blank = () => ({ v: 1, films: {}, platforms: [], quiz: { history: [], best: {} }, confirm: {}, additions: [], prefs: { theme: "auto", view: "grid", countWatchlist: true }, updated: null });
  K.state = (() => { try { return Object.assign(blank(), JSON.parse(localStorage.getItem(LS_KEY) || "{}")); } catch (e) { return blank(); } })();
  K.save = () => { K.state.updated = new Date().toISOString(); try { localStorage.setItem(LS_KEY, JSON.stringify(K.state)); } catch (e) { /* private mode */ } document.dispatchEvent(new CustomEvent("kinoman:state")); if (K.sync && K.sync.auto) K.sync.schedule(); };
  K.u = (id) => K.state.films[id] || {};
  K.setU = (id, patch) => { const cur = Object.assign({}, K.state.films[id] || {}, patch); Object.keys(cur).forEach((k) => (cur[k] === null || cur[k] === undefined) && delete cur[k]); if (Object.keys(cur).length) K.state.films[id] = cur; else delete K.state.films[id]; K.save(); };

  /* status: watched | want | drop | rec | none  (user choice beats seed data) */
  K.status = (f) => {
    const u = K.u(f.id);
    if (u.status) return u.status;
    if (f.lists.includes("seed_watched")) return "watched";
    if (f.lists.includes("watchlist")) return "want";
    if (f.lists.includes("rec")) return "rec";
    return "none";
  };
  K.liked = (f) => { const u = K.u(f.id); if (u.liked !== undefined) return u.liked; return f.seed && f.seed.liked ? 1 : 0; };
  K.rating = (f) => K.u(f.id).rating || null;
  K.isMine = (f) => ["watched", "want"].includes(K.status(f)) || f.lists.includes("watchlist");

  /* ---------- offers ---------- */
  K.myPlat = () => new Set(K.state.platforms);
  K.availableTo = (f, kinds = ["sub", "free"]) => (f.of || []).filter((o) => kinds.includes(o.k));
  K.onMyPlatforms = (f) => { const m = K.myPlat(); return (f.of || []).some((o) => (o.k === "sub" || o.k === "free") && m.has(o.t)); };
  K.platforms = (() => {
    const map = {};
    K.list.forEach((f) => (f.of || []).forEach((o) => { const p = (map[o.t] ||= { t: o.t, p: o.p, i: o.i, n: { sub: 0, free: 0, rent: 0, buy: 0, cinema: 0 }, ids: new Set() }); p.n[o.k] = (p.n[o.k] || 0) + 1; p.ids.add(f.id); }));
    return map;
  })();
  K.tvFor = (id) => (D.tv.airings || []).filter((a) => a.id === id && a.date >= K.todayISO());

  /* ---------- external portals (inspired by the 20 biggest film sites) ---------- */
  K.portals = (f) => {
    const w = f.wd || {}, q = encodeURIComponent(f.o || f.t), qpl = encodeURIComponent(f.t), y = f.y || "";
    const L = [];
    const add = (name, url, cls = "") => url && L.push({ name, url, cls });
    add("Filmweb", w.filmweb ? `https://www.filmweb.pl/${f.type === "SHOW" ? "serial" : "film"}/x-${y}-${w.filmweb}` : `https://www.filmweb.pl/search#/?query=${qpl}`, "y");
    add("IMDb", f.imdb ? `https://www.imdb.com/title/${f.imdb}/` : `https://www.imdb.com/find/?q=${q}`, "y");
    add("JustWatch", f.jw ? `https://www.justwatch.com${f.jw}` : null, "b");
    add("Letterboxd", w.letterboxd ? `https://letterboxd.com/film/${w.letterboxd}/` : (f.type === "MOVIE" ? `https://letterboxd.com/search/${q}/` : null), "g");
    add("Rotten Tomatoes", w.rt ? `https://www.rottentomatoes.com/${w.rt}` : null, "p");
    add("Metacritic", w.metacritic ? `https://www.metacritic.com/${w.metacritic}/` : null);
    add("TMDB", f.tmdb ? `https://www.themoviedb.org/${f.type === "SHOW" ? "tv" : "movie"}/${f.tmdb}?language=pl` : null);
    add("MUBI", w.mubi ? `https://mubi.com/pl/films/${w.mubi}` : null, "l");
    add("Upflix", `https://upflix.pl/szukaj?q=${qpl}`);
    add("Teleman", `https://www.teleman.pl/szukaj?q=${qpl}`);
    add("Wikipedia PL", w.plwiki || null);
    add("Wikipedia EN", w.enwiki || null);
    add("Wikidata", w.qid ? `https://www.wikidata.org/wiki/${w.qid}` : null);
    add("FilmAffinity", w.filmaffinity ? `https://www.filmaffinity.com/en/film${w.filmaffinity}.html` : null);
    add("AlloCiné", w.allocine ? `https://www.allocine.fr/film/fichefilm_gen_cfilm=${w.allocine}.html` : null);
    add("Kinopoisk", w.kinopoisk ? `https://www.kinopoisk.ru/film/${w.kinopoisk}/` : null);
    add("Douban", w.douban ? `https://movie.douban.com/subject/${w.douban}/` : null);
    add("Trakt", w.trakt ? `https://trakt.tv/${w.trakt}` : null);
    add("Criterion", w.criterion ? `https://www.criterion.com/films/${w.criterion}` : null);
    add("Box Office Mojo", w.boxofficemojo ? `https://www.boxofficemojo.com/title/${f.imdb}/` : null);
    add("AllMovie", w.allmovie ? `https://www.allmovie.com/movie/${w.allmovie}` : null);
    add("OFDb", w.ofdb ? `https://www.ofdb.de/film/${w.ofdb}/` : null);
    add("Zwiastun (YouTube)", `https://www.youtube.com/results?search_query=${encodeURIComponent((f.o || f.t) + " " + y + " trailer")}`, "p");
    return L;
  };

  /* ---------- daily content (deterministic per day, works offline) ---------- */
  K.daily = () => {
    const r = K.rng("kinoman" + K.dayKey());
    const pool = K.list.filter((f) => ["want", "rec"].includes(K.status(f)) && f.bd && f.bd.length);
    const avail = pool.filter((f) => K.availableTo(f).length);
    const mine = K.state.platforms.length ? pool.filter((f) => K.onMyPlatforms(f)) : avail;
    const tvToday = (D.tv.airings || []).filter((a) => a.date === K.todayISO() && pool.some((f) => f.id === a.id));
    let pick;
    if (tvToday.length && r() < 0.5) pick = K.films[K.pick(tvToday, r).id];
    else pick = K.pick(mine.length ? mine : pool, r) || K.list[0];
    const today = K.todayISO().slice(5);
    const anniv = K.list.filter((f) => f.date && f.date.slice(5) === today).map((f) => ({ k: "Rocznica premiery", id: f.id, x: `Dziś ${new Date().getFullYear() - +f.date.slice(0, 4)}. rocznica premiery „${f.t}” (${f.date}).`, src: f.jw ? "https://www.justwatch.com" + f.jw : null }));
    const bday = Object.values(D.people || {}).filter((p) => p.birth && p.birth.slice(5, 10) === today).map((p) => ({ k: "Urodziny", x: `Dziś urodziny: ${p.pl || p.name} (ur. ${p.birth.slice(0, 10)}${p.death ? ", zm. " + p.death.slice(0, 10) : ""}).`, src: `https://www.wikidata.org/wiki/${p.qid}`, id: (p.films || [])[0] }));
    const leaving = (D.trivia || []).filter((t) => t.date_to && t.date_to >= K.todayISO() && t.date_to <= addDays(K.todayISO(), 21) && K.films[t.id] && K.status(K.films[t.id]) !== "watched");
    const rest = K.shuffle((D.trivia || []).filter((t) => !t.date_to && K.films[t.id]), r);
    const facts = [...anniv, ...bday, ...rest].slice(0, 6);
    return { pick, facts, leaving, tvToday };
  };
  function addDays(iso, n) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
  K.addDays = addDays;

  /* ---------- rankings of people ---------- */
  K.filmWeight = (f, opts = {}) => {
    const st = K.status(f), r = K.rating(f), lk = K.liked(f);
    if (st === "watched") {
      if (r) return { w: r - 5, why: `ocena ${r}/10` };
      if (lk === 1) return { w: 3, why: "podobał się" };
      if (lk === -1) return { w: -3, why: "nie podobał się" };
      return { w: 1, why: "obejrzany" };
    }
    if (st === "drop") return { w: -2, why: "porzucony" };
    if (st === "want" && opts.countWatchlist !== false) return { w: 1, why: "chcę obejrzeć" };
    return { w: 0, why: "" };
  };
  K.rankPeople = (kind, opts = {}) => {
    const m = {};
    K.list.forEach((f) => {
      const { w, why } = K.filmWeight(f, opts);
      if (!w) return;
      const people = kind === "dir" ? (f.dir || []).map((n) => ({ key: n, n })) : (f.cast || []).slice(0, 6).map((c) => ({ key: String(c.id), n: c.n, c: c.c }));
      people.forEach((p) => {
        const e = (m[p.key] ||= { key: p.key, n: p.n, score: 0, films: [], pos: 0, neg: 0 });
        e.score += w; e.films.push({ id: f.id, w, why, c: p.c });
        if (w > 0) e.pos++; else e.neg++;
      });
    });
    return Object.values(m).filter((e) => e.films.length >= (opts.min || 1)).sort((a, b) => b.score - a.score || b.films.length - a.films.length || a.n.localeCompare(b.n));
  };

  /* ---------- calendar export (.ics, works with Apple Calendar) ---------- */
  K.ics = (airings) => {
    const p = (n) => String(n).padStart(2, "0");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kinoman//PL", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Kinoman TV", "X-WR-TIMEZONE:Europe/Warsaw",
      "BEGIN:VTIMEZONE", "TZID:Europe/Warsaw", "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
      "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD", "END:VTIMEZONE"];
    airings.forEach((a) => {
      const f = K.films[a.id]; if (!f) return;
      const [Y, M, Dd] = a.date.split("-"), [h, mi] = a.time.split(":");
      const start = `${Y}${M}${Dd}T${p(h)}${p(mi)}00`;
      const dur = f.rt || 120, end = new Date(+Y, +M - 1, +Dd, +h, +mi + dur);
      const e = `${end.getFullYear()}${p(end.getMonth() + 1)}${p(end.getDate())}T${p(end.getHours())}${p(end.getMinutes())}00`;
      lines.push("BEGIN:VEVENT", `UID:${a.id}-${start}-${K.hash(a.channel)}@kinoman`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
        `DTSTART;TZID=Europe/Warsaw:${start}`, `DTEND;TZID=Europe/Warsaw:${e}`, `SUMMARY:${f.t} — ${a.channel}`,
        `DESCRIPTION:${(f.o !== f.t ? f.o + ", " : "") + (f.y || "")} · źródło: Teleman`, `URL:${a.url}`, "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:Kinoman", "END:VALARM", "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.join("\r\n");
  };
  K.download = (name, content, type = "application/json") => {
    const blob = new Blob([content], { type }); const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  /* ---------- optional GitHub sync (state.json in your repo) ---------- */
  K.sync = {
    cfg: () => { try { return JSON.parse(localStorage.getItem("kinoman.gh") || "{}"); } catch (e) { return {}; } },
    setCfg: (c) => localStorage.setItem("kinoman.gh", JSON.stringify(c)),
    get auto() { return !!this.cfg().auto; },
    _t: null,
    schedule() { clearTimeout(this._t); this._t = setTimeout(() => this.push().catch(() => {}), 4000); },
    async api(path, opt = {}) {
      const c = this.cfg(); if (!c.token || !c.repo) throw new Error("Brak konfiguracji");
      const r = await fetch(`https://api.github.com/repos/${c.repo}/contents/${path}`, { ...opt, headers: { Authorization: `Bearer ${c.token}`, Accept: "application/vnd.github+json", ...(opt.headers || {}) } });
      if (!r.ok && r.status !== 404) throw new Error(`GitHub ${r.status}`);
      return r.status === 404 ? null : r.json();
    },
    async pull() {
      const j = await this.api("user/state.json"); if (!j) return null;
      const txt = new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
      return JSON.parse(txt);
    },
    async push() {
      const cur = await this.api("user/state.json");
      const body = new TextEncoder().encode(JSON.stringify(K.state, null, 1));
      let bin = ""; body.forEach((b) => (bin += String.fromCharCode(b)));
      await this.api("user/state.json", { method: "PUT", body: JSON.stringify({ message: "Kinoman: aktualizacja stanu użytkownika", content: btoa(bin), sha: cur && cur.sha }) });
      return true;
    },
  };
})();
