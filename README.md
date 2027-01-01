<p align="center">
  <img src="docs/title.jpg" alt="PRL Rally — ekran tytułowy" width="900">
</p>

<h1 align="center">PRL Rally</h1>

<p align="center">
  <em>PRL Rally — a 3D rally game with classic Polish cars for the browser.</em><br>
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

Gra rajdowa klasycznymi polskimi autami. Dziewięć tras, jedenaście aut, cztery pory roku, dzień i noc. Ścigasz się z pięcioma rywalami, jeździsz na czas, swobodnie albo rozwozisz paczki.

**PRL Rally** is a 3D rally game: pick one of nine Polish routes and one of eleven classic cars, then race five rivals, beat your own ghost, roam freely or deliver parcels. Polish and English interface.

## Trasy

| | | |
|---|---|---|
| ![Tatry](docs/trasa-tatry.jpg) | ![Bieszczady](docs/trasa-bieszczady.jpg) | ![Mazury](docs/trasa-mazury.jpg) |
| **Tatry i Zakopane** | **Bieszczady** | **Mazury** |
| ![Kazimierz Dolny](docs/trasa-kazimierz.jpg) | ![Hel](docs/trasa-hel.jpg) | ![Jura](docs/trasa-jura.jpg) |
| **Kazimierz Dolny** | **Półwysep Helski** | **Jura Krakowsko-Częstochowska** |
| ![Karpacz](docs/trasa-karpacz.jpg) | ![Beskid](docs/trasa-beskid.jpg) | ![Gdańsk](docs/trasa-gdansk.jpg) |
| **Karpacz i Karkonosze** | **Beskid Śląski** | **Gdańsk nad Motławą** |

## Auta

![Auta zbudowane w kodzie gry](docs/auta.jpg)

Fiat 125p, Fiat 125p Kombi, Fiat 126p, Polonez MR'78, Syrena 105, Syrena Bosto, Warszawa M20, Nysa 522, Żuk A-06, Tarpan 233 i Tarpan Honker 4x4. Każde ma własną masę, moc, napęd, zawieszenie i przyczepność.

## Co jest w grze

- **Wyścig**: pięciu rywali, od jednego do trzech okrążeń, trzy poziomy trudności, tabela wyników.
- **Swobodna jazda**: ruch innych aut i piesi na poboczu.
- **Zderzenia aut**: odbicie zależy od masy i prędkości, a uderzenie w tylny bok obraca auto (manewr PIT).
- **Życie na trasie**: przejazd kolejowy ze szlabanami i pociągiem, kałuże z wodą na szybie i wycieraczki, sarny, krowy, traktor Ursus na poboczu i kibice na zakrętach.
- **Malowanie**: kolor i wykończenie lakieru, gotowe malowania i naklejki kładzione wprost na modelu, osobno dla każdego auta. Zapis zostaje w przeglądarce.
- **Rozwóz paczek**: osiem adresów na trasie. Ładunek przesuwa się na zakrętach i może spaść, a zgubioną paczkę da się podnieść.
- **Próba czasowa**: punkty kontrolne i duch najlepszego przejazdu.
- **Pora dnia i pogoda** do wyboru przed jazdą.
- **Minimapa** z trasą i profilem wysokości.
- **Tryb foto** i obrót kamery myszą.
- **PL/EN**: cały interfejs w dwóch językach.

## Sterowanie

| Klawisz | Akcja |
|---|---|
| `W` `S` / `↑` `↓` | gaz, hamulec i cofanie (kamera patrzy wtedy do tyłu) |
| `A` `D` / `←` `→` | skręt |
| `Space` | hamulec ręczny |
| Mysz | obrót kamery, kółko przybliża |
| `C` | zmiana kamery |
| `R` | powrót na drogę |
| `L` | światła |
| `V` | wycieraczki |
| `P` | tryb foto |
| `M` / `N` | dźwięk / muzyka |
| `H` | dane techniczne, w tym liczba klatek |
| `H`, potem `K` | strojenie dźwięku silnika (dla developera) |
| `Esc` | pauza |

Działa też pad, przewodowy i Bluetooth (Xbox, PlayStation, Switch Pro i inne). Przeglądarka zgłasza go dopiero po wciśnięciu
dowolnego przycisku. Lewa gałka: skręt, RT: gaz, LT: hamulec i wsteczny, A: ręczny, B: powrót na drogę, X: klakson, Y: kamera,
LB: światła, RB: spojrzenie w tył, prawa gałka: obrót kamery, Start: pauza, Select: foto. Po menu chodzi się krzyżakiem lub gałką, LB i RB zmieniają auto.

W menu strzałki ← → zmieniają trasę, ↑ ↓ pojazd. Tryb jazdy, kamera, jakość obrazu i głośność są w „Ustawieniach”.
Nietypowy pad ustawisz przyciskiem „Pad” w menu albo w pauzie. Test: `node tools/pad_test.mjs`.
Gdy przycisk pada sam pulsuje (tryb turbo), gra go pomija i pisze w menu, który to; jeśli to gaz, przechodzi on na dolny przycisk.

Na telefonie i tablecie sterowanie dotykowe włącza się samo: drążek po lewej, gaz, hamulec i ręczny po prawej, przeciąganie obraca
kamerę. Na Androidzie gra przechodzi na pełny ekran w poziomie. Test: `node tools/touch_test.mjs`.

## Uruchomienie

```bash
npm install
npm run dev            # serwer deweloperski, http://127.0.0.1:5173
npm run build          # dist/
node tools/previews.mjs  # zdjęcia tras do menu (public/previews), po zmianie trasy, przy włączonym npm run dev
npm run paczka         # build i jeden plik do otwarcia dwuklikiem: eksport/PRL-Rally.html
```

Potrzebna jest przeglądarka z WebGL 2. Folder `dist/` nie działa otwarty z dysku (`file://`), do tego służy wersja jednoplikowa.

## Struktura projektu

```
src/
  maps/              dane dziewięciu tras
  core/              teren, droga, niebo, woda, pogoda, postprocessing
  props/             budynki, drzewa, latarnie, ogrodzenia
  vehicles/          auta, fizyka i dane aut (specs.js)
  vehicles/models/   modele aut budowane w kodzie
  engine-sim/        dźwięk silników: synteza, presety (vehicles.js), panel strojenia
  game/              pętla gry, tryby, ładunek, kamery, HUD, reszta dźwięku
models/auta/         te same auta wyeksportowane do GLB
models/fiat125p/     wcześniejszy model proceduralny (Blender, skrypty)
public/models/       fiat125p_kombi.glb (wcześniejszy model z Blendera)
tools/               testy i eksport
```

## Modele aut

Wszystkie jedenaście aut to własne modele, budowane w kodzie gry. Ich kopie w formacie GLB (Blender, Godot, Unity i inne) leżą w [`models/auta/`](models/auta/). Tworzy je skrypt `tools/export_glb.mjs` przy włączonym `npm run dev`.

To projekt fanowski. Nazwy marek i modeli aut są znakami towarowymi ich właścicieli;
projekt nie jest z nimi powiązany. Szczegóły licencji: [ASSETS.md](ASSETS.md).

## Testy

`tools/physics_test.mjs` przejeżdża trasy automatycznym kierowcą i mierzy odległość kół od terenu:

```bash
node tools/physics_test.mjs all polonez
```

Test zdarzeń na trasie, zderzeń i garażu (dwa pierwsze przy włączonym `npm run dev`, adres jako argument):

```bash
node tools/live_test.mjs http://127.0.0.1:5173/
node tools/garage_test.mjs http://127.0.0.1:5173/
node tools/crash_test.mjs
```

## Technologie

- [Three.js](https://threejs.org/) 0.188 (MIT)
- [Vite](https://vite.dev/) 8 (MIT)
- Własne shadery: niebo, teren, woda, światła, ślady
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
