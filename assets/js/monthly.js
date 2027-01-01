/* One immutable selection per browser and edition. Nothing here enters the GitHub sync. */
window.initMonthly = function (K, feed, store) {
  "use strict";
  const key = "kinoman.monthly.v1";
  let saved;
  try { saved = JSON.parse(store.get(key)); } catch (_) { /* use fresh state */ }
  if (!Array.isArray(saved?.picks) || !Array.isArray(saved?.history) || !Array.isArray(saved?.archive)) {
    saved = { month: "", picks: [], history: [], archive: [] };
  }
  const put = (f) => {
    if (!K.films[f.id]) {
      K.films[f.id] = f;
      K.list.push(f);
    }
    return K.films[f.id];
  };
  const identity = (f) => [f.id, f.imdb, f.tmdb && "tmdb:" + f.tmdb,
    ...[f.o, f.t].filter(Boolean).map(t => K.norm(t) + ":" + f.y)].filter(Boolean);
  const isNew = saved.month < feed.month;
  if (isNew) {
    // Keep previously selected films usable after they leave the charts.
    for (const { film } of saved.picks) {
      const { id, t, o, y, g, dir, cast, imdb, tmdb, jw, p, rt, type, sc } = film;
      saved.archive.push({ id, t, o, y, g, dir, cast, imdb, tmdb, jw, p, rt, type, sc, lists: ["monthly"] });
    }
  }
  for (const f of saved.archive) {
    if (!K.u(f.id).cleared && Object.keys(K.u(f.id)).length) put(f);
  }
  if (isNew) {
    const used = new Set([...saved.history, ...K.list.flatMap(identity)]);
    const imported = K.state.additions || [];
    const eligible = f => f.type === "MOVIE" && !identity(f).some(id => used.has(id)) &&
      !K.rating(f) && !K.u(f.id).views?.length && !K.u(f.id).watchedAt && K.liked(f) !== -1 &&
      ["none", "rec"].includes(K.status(f)) &&
      !imported.some(a => (!a.year || +a.year === +f.y) && [f.o, f.t].some(t => K.norm(t) === K.norm(a.title)));
    const favorites = K.list.filter(f => K.liked(f) !== -1 && K.status(f) !== "drop" &&
      (K.rating(f) ? K.rating(f) >= 70 : K.liked(f) === 1));
    const actors = f => (f.cast || []).slice(0, 7).map(c => c.n);
    const topics = [
      ["wspinaczka i góry", /\b(wspinacz|himalaj|himalaiz|alpinis|everest|k2\b|mountaineer|climbing|szczyt gorsk)/],
      ["przestępstwa i śledztwa", /\b(przestep|oszust|sledztw|dochodzen|kryminal|policj|police|fraud|morderstw|zabojstw|murder)/],
      ["start-upy i Dolina Krzemowa", /\b(startup|start up\b|dolin[ay] krzem|silicon valley)/],
      ["wyprawy kosmiczne", /\b(kosmicz|kosmos|astronaut|astronauci|orbite|spaceship|interstellar)/],
      ["sport i rywalizacja", /\b(sportow|olimpij|maraton|wyscig|mistrzostw|pilkar|turniej|championship)/],
      ["wojna", /\b(wojna|wojny|wojen|zolnier|frontow|soldier|wartime)/],
    ];
    const themes = f => topics.filter(([, pattern]) => pattern.test(K.norm([f.t, f.o, f.d].join(" ")))).map(([name]) => name);
    const profile = favorites.map(f => ({ f, themes: themes(f), actors: actors(f) }));
    const candidates = feed.films.map(f => ({ ...f, lists: ["monthly"] })).filter(eligible).map(f => {
      let best = 0, extra = 0, why = "Popularny teraz w polskim katalogu JustWatch";
      const subjects = themes(f), cast = actors(f);
      for (const entry of profile) {
        const fav = entry.f;
        const theme = subjects.find(t => entry.themes.includes(t));
        const director = f.dir?.find(n => fav.dir?.includes(n));
        const actor = cast.find(n => entry.actors.includes(n));
        const genres = f.g.filter(g => fav.g?.includes(g));
        const sameFormat = f.g.includes("Dokumentalny") === !!fav.g?.includes("Dokumentalny");
        const overlap = genres.length / Math.sqrt(f.g.length * (fav.g?.length || 1)) * (sameFormat ? 1 : 0.3);
        const strength = ((director ? 6 : 0) + (actor ? 2.5 : 0) + (theme ? (sameFormat ? 3 : 1.5) : 0) + 4 * overlap) *
          ((K.rating(fav) || 83) - 50) / 33;
        extra += strength;
        if (strength <= best) continue;
        best = strength;
        const reason = director ? "Reżyseria: " + director : actor ? "W obsadzie: " + actor :
          theme ? "Wspólny temat: " + theme : "Wspólne gatunki: " + genres.slice(0, 2).join(", ");
        why = "Jeśli lubisz „" + fav.t + "” · " + (genres.length === 1 ? reason.replace("Wspólne gatunki:", "Wspólny gatunek:") : reason);
      }
      const days = (Date.parse(feed.asOf) - Date.parse(f.news)) / 86400000;
      const freshness = 3.2 * Math.exp(-days / 70);
      const quality = ((f.sc?.imdb || 6.4) - 6.4) * Math.min(1, Math.log10(1 + (f.sc?.votes || 0)) / 3);
      const score = best + Math.min(1.6, (extra - best) * 0.35) + freshness + quality +
        0.8 / Math.sqrt(f.chart) + (K.onMyPlatforms(f) ? 0.6 : 0);
      return { film: f, why, score };
    });
    const counts = new Map(), picks = [];
    const rank = p => p.score - Math.max(...p.film.g.map(g => counts.get(g) || 0)) * 0.7;
    while (picks.length < 10 && candidates.length) {
      candidates.sort((a, b) => rank(b) - rank(a) || a.film.id.localeCompare(b.film.id));
      const { film, why } = candidates.shift();
      if (!eligible(film)) continue;
      picks.push({ film, why });
      for (const id of identity(film)) used.add(id);
      for (const genre of film.g) counts.set(genre, 1 + (counts.get(genre) || 0));
    }
    // A partial or broken input must not destroy a complete previous edition.
    if (picks.length === 10) {
      saved = { month: feed.month, asOf: feed.asOf, picks, archive: saved.archive,
        history: [...saved.history, ...picks.flatMap(p => identity(p.film))] };
      store.set(key, JSON.stringify(saved));
    }
  }
  const picks = saved.picks.map(({ film, why }, i) => {
    const f = put({ ...film, lists: ["rec"], rec: { rank: 300 + i, monthly: why }, snapshot: saved.asOf });
    return { f, why, news: film.news, vod: film.date !== film.news };
  });
  return { month: saved.month, picks };
};
