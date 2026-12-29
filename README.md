# KINOMAN

Osobisty portal filmowy w stylu nowoczesnego brutalizmu. Działa jako statyczna strona bez serwera i bez AI w czasie działania, więc nie zużywa tokenów ani kredytów.

- **Lista do obejrzenia**: 134 tytuły z zapisanych postów na Instagramie i z odcinka Lekko Stronniczego. Tytuły niejednoznaczne trafiają do zakładki „Do potwierdzenia”, zamiast być przypisywane na siłę.
- **Rekomendacje**: 2 × liczba tytułów z listy. Wyznacza je jawny algorytm (ten sam reżyser, „podobne” z JustWatch, próg jakości IMDb), a przy każdej jest uzasadnienie.
- **Obejrzane**: statusy, oceny 1–10, „podobał się / nie podobał się”, notatki i daty. Zapisywane w przeglądarce, z opcjonalną synchronizacją do `user/state.json`.
- **Rankingi** reżyserów i aktorów liczone na żywo z Twoich ocen, statusów i listy „chcę obejrzeć”, z opisaną metodą.
- **Gdzie obejrzeć**: wszystkie polskie serwisy z JustWatch PL (abonament, za darmo, wypożyczenie, zakup, ceny, daty wygaśnięcia) i ponad 20 linków do portali filmowych (Filmweb, IMDb, Letterboxd, Rotten Tomatoes, Metacritic, MUBI, TMDB, Upflix, Teleman, Wikipedia itd.).
- **Program TV**: ramówki 65 stacji z Telemana (około 14 dni naprzód, odświeżane codziennie). Emisje można eksportować do Kalendarza Apple lub Google w formacie `.ics`.
- **Quizy**: 12 trybów (kadr, pikselowy plakat, zmierzona paleta, dominujący kolor, reżyser, postać, rok, opis bez tytułu, oś czasu, wyżej/niżej, czas trwania, kraj) oraz maraton i test dnia. Poziom trudności 1–10 można zmieniać w trakcie testu.
- **Codzienne ciekawostki i polecajki** są generowane deterministycznie z daty, więc działają też offline. Każda ciekawostka ma podane źródło.

## Uruchomienie lokalne

Otwórz `index.html` w przeglądarce (działa z `file://`) albo:

```bash
python3 -m http.server 8000   # http://localhost:8000
```

## Aktualizacja danych (bez AI)

```bash
pip install -r pipeline/requirements.txt
python pipeline/run.py          # dziennie: oferty VOD + program TV
python pipeline/run.py --full   # pełne przeliczenie: rekomendacje, Wikidata, IMDb, palety
```

GitHub Actions (`.github/workflows/daily.yml`) robi to automatycznie każdego dnia, a w poniedziałki wykonuje pełne przeliczenie. Uruchamia się też po każdej zmianie `user/state.json`, czyli po synchronizacji ocen z portalu.

## Potok danych

| Etap | Plik | Źródło |
| --- | --- | --- |
| Dopasowanie tytułów | `pipeline/resolve.py` | JustWatch PL: ścieżka z raportu, potem tytuł + rok, bez zgadywania |
| Szczegóły i oferty | `pipeline/details.py` | JustWatch PL GraphQL |
| Identyfikatory portali, Oscary, budżety, plenery | `pipeline/wikidata.py` | Wikidata (CC0) |
| Reżyserzy (urodziny) | `pipeline/people.py` | IMDb title.crew + Wikidata |
| Rekomendacje | `pipeline/recs.py`, `select_recs.py` | IMDb Datasets + JustWatch „similar” |
| Palety kolorów | `pipeline/palette.py` | pomiar kadrów (Pillow, median cut) |
| Program TV | `pipeline/tv.py` | Teleman, dopasowanie tytułu i roku |
| Złożenie | `pipeline/build.py` | wynik: `data/kinoman.js` |

Dane o dostępności zmieniają się codziennie, więc przed zakupem lub wypożyczeniem warto sprawdzić ofertę bezpośrednio w serwisie.
