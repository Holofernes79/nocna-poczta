<p align="center">
  <img src="docs/title.jpg" alt="Nocna Poczta — ekran tytułowy" width="900">
</p>

<h1 align="center">Nocna Poczta</h1>

<p align="center">
  <em>Nocna Poczta (Night Mail) — a cozy 3D winter delivery game for the browser.</em><br>
  Zbudowana w Three.js. Dwujęzyczna: polski / English.
</p>

<p align="center">
  <a href="https://github.com/Holofernes79/nocna-poczta/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Holofernes79/nocna-poczta?label=release"></a>
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-2f6f4e">
  <img alt="Three.js" src="https://img.shields.io/badge/three.js-0.188-000000">
  <img alt="WebGL 2" src="https://img.shields.io/badge/WebGL-2-5588aa">
</p>

## Zagraj online

▶ **https://holofernes79.github.io/nocna-poczta/** — wersja przeglądarkowa, bez instalacji (GitHub Pages).

Krótka, stylizowana gra 3D o rozwożeniu paczek w górskiej wiosce. Noc, śnieg, ciepłe okna i mały Fiat 125p. Bez pośpiechu, bez walki, bez licznika czasu — tylko ty, droga i osiem adresów.

**Night Mail** is a short, stylised winter driving game: deliver eight parcels through a snowy mountain village, follow the green arrow and enjoy the quiet. No timer, no combat — just the road, warm windows and a little Fiat 125p.

## Zrzuty ekranu

| | |
|---|---|
| ![Widok z jazdy](docs/village.jpg) | ![Dwa stożki świateł](docs/beams.jpg) |
| **Wieś nocą** — ciepłe okna, girlandy i śnieg | **Światła** — dwa osobne stożki, ręczny i drift |
| ![Zielona strzałka](docs/arrow.jpg) | ![Auto na lodzie](docs/pond.jpg) |
| **Dostawa** — strzałka opada grotem w dół na skrzynkę | **Staw** — auto i obiekty siedzą na lodzie |
| ![Śnieg na dachu](docs/snow-roof.jpg) | ![Środek mapy](docs/map-center.jpg) |
| **Chatka rybacka** — śnieg leży na dachu | **Środek mapy** — pełny skan, zero zapadnięć |
| ![Skarpa drogi](docs/road-bank.jpg) | ![Drift](docs/drift.jpg) |
| **Skarpa** — koła na śniegu, nie pod siatką | **Hamulec ręczny** — tył ucieka, zostają ślady |

## Co jest w grze

- **Osiem dostaw** w górskiej wiosce — chaty, kościół, staw, zagroda.
- **Zielona strzałka** z pierścieniem i wiązką; opada z góry na skrzynkę i wskazuje miejsce dostawy.
- **Minimapa** z trasą, ośmioma numerami, bieżącym celem i linią do celu.
- **Fiat 125p** — model z Sketchfab (miechh, CC BY 4.0) z kołami z modelu proceduralnego, światła mijania, stopu, cofania, kierunkowskazy.
- **Fizyka**: napęd na tylną oś, skręt do 37,8°, ręczny zarzucający tyłem, cofanie z obrotem kamery o 180°.
- **Ślady na śniegu**, animowane proporczyki, dym z kominów, padający śnieg, ciepłe światła okien.
- **PL/EN** — cały interfejs i nazwy domów w dwóch językach.
- **Kamera**: pościg, wysoki pościg, z maski (w masce stożki świateł są ukryte, żeby nie migotały).

## Sterowanie

| Klawisz | Akcja |
|---|---|
| `W` / `↑` | gaz |
| `S` / `↓` | cofanie / hamulec |
| `A` `D` / `←` `→` | skręt |
| `Space` | hamulec ręczny |
| `C` | zmiana kamery |
| `M` | dźwięk włącz / wyłącz |
| `F` | licznik FPS (pokazuje poziom wydajności, dpr, liczbę świateł) |
| `Esc` | pauza |

## Uruchomienie

### Bez serwera — dwuklik na pliku

Najprościej: weź `eksport/Nocna-Poczta.html` i otwórz go podwójnym kliknięciem. Jeden plik, ~3 MB, bez internetu, bez Node, bez instalacji — wszystko (kod, model auta, czcionki) jest w środku.

```bash
npm run paczka          # = vite build + node tools/make_single.mjs
```

Build `dist/` **nie** zadziała z pliku (`file://`) — przeglądarki blokują zewnętrzne moduły ES z dysku. Dlatego skrypt pakujący wstrzykuje bundel jako zwykły `<script>` na końcu `<body>`, a `vite.config.js` ustawia `base: './'` dla ścieżek względnych. Jeśli gra mimo to nie wstanie, zamiast pustego ekranu pokaże się ekran z przyczyną (brak WebGL 2, błąd skryptu, zablokowany moduł).

### Wydajność (Firefox vs Chrome)

Firefox na tym samym GPU wypada wyraźnie słabiej niż Chrome, więc gra ma **regulator wydajności** (`src/perf.js`): mierzy realny czas klatki i sam dobiera rozdzielczość renderowania (1,5 → 1,25 → 1,0 → 0,85 → 0,72), liczbę świateł punktowych (9 → 6 → 4), rozmiar mapy cieni (2048 → 1024) oraz bloom/SMAA. Poziom zmienia się co ~1,5 s w dół i co ~4,5 s w górę, gdy klatki są szybkie.

- Firefox startuje na poziomie `mid` (dpr 1,0, bez SMAA), Chrome/Edge na `max`.
- W pauzie (Esc) przyciski **Płynna / Ostra** przypinają poziom na stałe i wyłączają automat.
- `F` pokazuje licznik: `58 fps · dpr 1.25 · high · świateł 9 · cień 2048`.
- Wymuszenie z adresu: `?quality=low` albo `?dpr=0.85`.

### Serwer deweloperski

```bash
npm install
npm run dev
```

Otwórz `http://127.0.0.1:5173`. Potrzebny jest Chrome, Edge lub Firefox z WebGL 2.

### Build produkcyjny

```bash
npm run build          # dist/
npm run preview        # podgląd builda
node tools/make_single.mjs   # jeden plik HTML: eksport/Nocna-Poczta.html
```

Gotową grę można też pobrać z [najnowszego wydania](https://github.com/Holofernes79/nocna-poczta/releases/latest) — ZIP zawiera standalone HTML, raport PDF i 22 zrzuty ekranu.

## Struktura projektu

```
src/
  world/       teren, droga, domy, drzewa, niebo, śnieg, lód, latarnie
  car/         model GLB, fizyka, światła, koła, pakiety
  fx/          ślady, światła, postprocessing
  ui/          HUD, minimapa, i18n
  audio/       dźwięki WebAudio
  game.js      pętla gry i kamera
  main.js      wejście
public/
  models/      fiat125p_scene.glb
  fonts/       Inter i Cormorant Garamond (OFL)
models/fiat125p/   źródło modelu: Blender, skrypty, tekstury, rendery
tools/             skrypty weryfikacji i eksportu (mapa, fizyka, single-file)
docs/              zrzuty ekranu do README
```

## Model auta

Fiat 125p pochodzi z modelu **miechh** opublikowanego na Sketchfab
([Fiat 125p](https://sketchfab.com/3d-models/fiat-125p-01de3a195d6349519d84e472208c9e5e)),
licencja **CC BY 4.0**. Model nie ma kół — dołączyłem koła z wcześniejszego
modelu proceduralnego (`.blend` i skrypty w `models/fiat125p/`), przeskalowałem
nadwozie do wymiarów katalogowych i wyeksportowałem całość jako
`public/models/fiat125p_scene.glb` skryptem `tools/blender_merge_cars.py`.

To projekt fanowski. „Fiat” i „125p” są znakami towarowymi ich właścicieli;
projekt nie jest z nimi powiązany. Model i grafika są udostępnione na licencji
CC BY 4.0 — szczegóły w [ASSETS.md](ASSETS.md).

## Testy i weryfikacja

Gra była rozwijana z podejściem „najpierw dowód”:

- `tools/map_scan.mjs` — skan całej mapy: **19 881 punktów** (`[-560, 560]` co 8 m + centrum co 4 m), **0 zapadnięć, 0 lewitacji**, maks. różnica +1,2 cm (kontakt śniegu).
- `tools/physics_tune_test.mjs` — promień skrętu, zachowanie ręcznego, blokada tylnej osi.
- `tools/test_single.mjs` — sprawdzenie gotowego pliku single-file bez błędów konsoli.
- `tools/hud_contact.mjs`, `tools/flagcheck.mjs` — kontakt kół i animacja proporczyków.

Siatka śniegu ma `userData.collidable = true` i własny sampler trójkątów; auto, obiekty i roślinność stoją na tej samej powierzchni, którą widać.

## Technologie

- [Three.js](https://threejs.org/) 0.188 (MIT)
- [Vite](https://vite.dev/) 8 (MIT)
- Własne shadery: niebo, śnieg, światła, ślady
- WebGL 2 / Canvas 2D (minimapa) / WebAudio
- Puppeteer + Chrome CDP tylko w narzędziach deweloperskich

## Licencja

- **Kod:** MIT — [LICENSE](LICENSE)
- **Autorska grafika, model, świat, zrzuty ekranu, raport:** CC BY 4.0 — [ASSETS.md](ASSETS.md)
- **Czcionki:** Inter i Cormorant Garamond — SIL OFL 1.1 (`public/fonts/OFL-*.txt`)
- **Three.js / Vite:** MIT; **Puppeteer:** Apache-2.0 (tylko dev)

Zdjęcia referencyjne użyte podczas modelowania nie są częścią repozytorium.

## Autor

**Dread Thorn Studio** · 2026

Projekt prywatny, otwarty na GitHubie. Zapraszam do issues i pull requestów.
