# KINOMAN

Osobisty portal filmowy w stylu nowoczesnego brutalizmu. Działa jako statyczna strona bez serwera i bez AI w czasie działania, więc nie zużywa tokenów ani kredytów.

- **Lista do obejrzenia**: 134 tytuły z zapisanych postów na Instagramie i z odcinka Lekko Stronniczego. Tytuły niejednoznaczne trafiają do zakładki „Do potwierdzenia”, zamiast być przypisywane na siłę.
- **Rekomendacje**: 2 × liczba tytułów z listy. Wyznacza je jawny algorytm (ten sam reżyser, „podobne” z JustWatch, próg jakości IMDb), a przy każdej jest uzasadnienie.
- **Obejrzane i oceny 1–100** (zakładka „Oceny”): ikona oka na każdym plakacie oznacza tytuł jako obejrzany jednym kliknięciem (z „Cofnij”). W karcie filmu suwak 1–100, przyciski ±1/±5, progi słowne (1–20 strata czasu, 21–40 słaby, 41–55 przeciętny, 56–70 dobry, 71–85 bardzo dobry, 86–95 wybitny, 96–100 arcydzieło), wpisywanie cyfr z klawiatury (7, 8 → 78), klawisz **W**, statusy „W trakcie” i „Porzucone”, daty i historia powtórnych seansów. Przy ocenie portal pokazuje, ile Twoich ocen przebija tytuł, różnicę względem IMDb i tytuły o podobnej ocenie.
  - Tryby: **Widziałem?** (szybkie przejście przez tytuły od najpopularniejszych: W / N / C), **Szybkie ocenianie** (obejrzane bez oceny, po kolei) i **Kalibracja** (porównanie par o zbliżonych ocenach; wybór lepszego minimalnie poprawia skalę).
  - Statystyki: średnia, mediana, odchylenie, histogram, średnie dla gatunków, reżyserów, dekad i krajów, porównanie z IMDb, edytowalna tabela wszystkich obejrzanych, eksport CSV, tytuły spoza portalu i zaznaczanie wielu filmów naraz.
  - Dane zostają w przeglądarce (schemat v2). Starsze oceny 1–10 są przeliczane automatycznie (×10). Synchronizacja z `user/state.json` scala zmiany per tytuł (nowsza wygrywa), więc oceny z dwóch urządzeń się nie nadpisują. Testy logiki: `node tests/core.test.js`.
- **Rankingi** reżyserów i aktorów liczone na żywo z Twoich ocen, statusów i listy „chcę obejrzeć”, z opisaną metodą.
- **Gdzie obejrzeć**: wszystkie polskie serwisy z JustWatch PL (abonament, za darmo, wypożyczenie, zakup, ceny, daty wygaśnięcia) i ponad 20 linków do portali filmowych (Filmweb, IMDb, Letterboxd, Rotten Tomatoes, Metacritic, MUBI, TMDB, Upflix, Teleman, Wikipedia itd.).
- **Program TV**: ramówki 70 stacji z Telemana (około 14 dni naprzód, odświeżane codziennie). Emisje można eksportować do Kalendarza Apple lub Google w formacie `.ics`.
- **Quizy**: 12 trybów (kadr, pikselowy plakat, zmierzona paleta, dominujący kolor, reżyser, postać, rok, opis bez tytułu, oś czasu, wyżej/niżej, czas trwania, kraj) oraz maraton i test dnia. Poziom trudności 1–10 można zmieniać w trakcie testu.
- **Codzienne ciekawostki i polecajki** są generowane deterministycznie z daty, więc działają też offline. Każda ciekawostka ma podane źródło.

## Uruchomienie lokalne

Otwórz `index.html` w przeglądarce (działa z `file://`) albo:

```bash
python3 -m http.server 8000   # http://localhost:8000
```

## Aktualizacja danych (bez AI)

Sekcja „Twoja dziesiątka” na ekranie Start korzysta z polskich zestawień JustWatch.
Pierwsze uruchomienie `pipeline/run.py` w miesiącu (Europe/Warsaw) pobiera filmy
z ostatnich 365 dni z ofertą w Polsce. Kolejne uruchomienia pomijają gotową edycję.
Przy błędzie pozostaje poprzednia pula, a kolejna aktualizacja ponawia próbę.
Przy pierwszym otwarciu nowej edycji przeglądarka wybiera 10 tytułów na podstawie
polubień, ocen od 70/100, tematów, twórców, gatunków, świeżości premier i ofert.
Wyklucza m.in. bieżący katalog i poprzednie dziesiątki w tej przeglądarce.
Dobór, historia i skrócone dane starszych filmów pozostają w `kinoman.monthly.v1`
lokalnie, poza synchronizacją. Wyczyszczenie danych usuwa też historię propozycji.
Oferty z miesięcznej puli są datowane na dzień pobrania. Test: `node tests/monthly.test.js`.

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
