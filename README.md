<p align="center">
  <img src="docs/title.jpg" alt="PRL Rally — ekran tytułowy" width="900">
</p>

<h1 align="center">PRL Rally</h1>

<p align="center">
  <em>Rajdy klasycznych polskich aut w przeglądarce. Rally racing with classic Polish cars, in your browser.</em><br>
  Zbudowana w Three.js. Dwujęzyczna: polski / English.
</p>

<p align="center">
  <a href="https://holofernes79.github.io/prl-rally/"><img alt="Zagraj online" src="https://img.shields.io/badge/zagraj-online-e0a040"></a>
  <img alt="Wersja" src="https://img.shields.io/github/package-json/v/Holofernes79/prl-rally?label=wersja">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-2f6f4e">
  <img alt="Three.js" src="https://img.shields.io/badge/three.js-0.188-000000">
  <img alt="WebGL 2" src="https://img.shields.io/badge/WebGL-2-5588aa">
</p>

## Zagraj online

▶ **https://holofernes79.github.io/prl-rally/** — wersja przeglądarkowa, bez instalacji (GitHub Pages).

Gra rajdowa klasycznymi polskimi autami. Startujesz z końca stawki i gonisz pięciu rywali po dziewięciu trasach w Polsce, od ośnieżonych Tatr po plaże Helu i mokry bruk Gdańska. Do wyboru jest jedenaście aut, od Malucha po Honkera. Możesz też pojechać na czas, pojeździć swobodnie albo rozwieźć paczki.

**PRL Rally** is a 3D rally game with classic Polish cars. You start at the back of the grid and chase five rivals along nine routes across Poland, from the snowy Tatras to the beaches of Hel and the wet cobbles of Gdańsk. There are eleven cars, four modes (race, time trial, free ride, parcel delivery), four seasons, and a Polish and English interface. No install: [play in the browser](https://holofernes79.github.io/prl-rally/).

## Trasy

Wszystkie zrzuty pochodzą z wyścigu w aktualnej wersji gry.

| | | |
|---|---|---|
| ![Tatry i Zakopane](docs/trasa-tatry.jpg) | ![Bieszczady](docs/trasa-bieszczady.jpg) | ![Mazury](docs/trasa-mazury.jpg) |
| **Tatry i Zakopane**<br>zima, 4,8 km, śnieg | **Bieszczady**<br>jesień, 5,2 km, asfalt | **Mazury**<br>lato, 6,1 km, bruk |
| ![Kazimierz Dolny](docs/trasa-kazimierz.jpg) | ![Półwysep Helski](docs/trasa-hel.jpg) | ![Jura Krakowsko-Częstochowska](docs/trasa-jura.jpg) |
| **Kazimierz Dolny**<br>wiosna, 4,5 km, bruk | **Półwysep Helski**<br>lato, 5,8 km, asfalt i piasek | **Jura Krakowsko-Częstochowska**<br>wiosna, 5,0 km, asfalt |
| ![Karpacz i Karkonosze](docs/trasa-karpacz.jpg) | ![Beskid Śląski](docs/trasa-beskid.jpg) | ![Gdańsk nad Motławą](docs/trasa-gdansk.jpg) |
| **Karpacz i Karkonosze**<br>zima, 5,6 km, śnieg | **Beskid Śląski**<br>jesień, 5,4 km, asfalt | **Gdańsk nad Motławą**<br>jesień, 4,2 km, mokry bruk |

## Auta

![Auta zbudowane w kodzie gry](docs/auta.jpg)

Fiat 125p, Fiat 125p Kombi, Fiat 126p, Polonez MR'78, Syrena 105, Syrena Bosto, Warszawa M20, Nysa 522, Żuk A-06, Tarpan 233 i Tarpan Honker 4x4. Każde ma własną masę, moc, napęd, zawieszenie i przyczepność, a także zegary i dźwięk silnika.

## Co jest w grze

**Cztery tryby**

- **Wyścig**: pięciu rywali, od jednego do trzech okrążeń, trzy poziomy trudności. Klasa mieszana albo wszyscy w takim samym aucie jak Twoje.
- **Na czas**: punkty kontrolne i duch najlepszego przejazdu.
- **Swobodna jazda**: bez zegara, na drodze inne auta i piesi.
- **Rozwóz paczek**: osiem adresów. Ładunek przesuwa się na zakrętach i może spaść, a zgubioną paczkę da się podnieść.

**Jazda**

- **Wskaźnik zakrętów** jak u pilota: kierunek, stopień od 1 do 6, nawroty i odległość.
- **Punkty za styl** za czyste zakręty i mijanie „na żyletki”.
- **Zderzenia**: auta odbijają się zależnie od masy i prędkości. Drewniane płoty pękają, a pachołki, opony i skrzynki się rozsypują (silnik fizyki Rapier).
- **Trzy tryby prowadzenia**: zręcznościowy, rajdowy i symulacja.
- **Kamery**: zza auta, z kabiny, z góry i z maski.

**Świat**

- **Ludzie i zwierzęta**: kibice za taśmą na zakrętach, piesi, sarny i krowy. Uciekają spod kół, ale nie zawsze zdążą, a potrącenie zwierzęcia zostawia ślady krwi.
- **Przy drodze**: przejazd kolejowy ze szlabanami i pociągiem, traktor Ursus, kałuże i wycieraczki.
- **Pora dnia i pogoda** do wyboru przed jazdą.

**Reszta**

- **Malowanie i naklejki**: kolor i wykończenie lakieru, gotowe malowania i naklejki kładzione wprost na modelu, osobno dla każdego auta. Zapis zostaje w przeglądarce.
- **Dźwięk silników** liczony na żywo, osobno dla każdego auta.
- **Film za metą** i tabela wyników.
- **Tryb foto**, minimapa z profilem wysokości.
- **Klawiatura, pad i dotyk**, cały interfejs po polsku i po angielsku.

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
| `H` | klakson; w malowaniu „Milicja” i „Pogotowie” włącza i wyłącza koguta z syreną |
| `T` | dane techniczne, w tym liczba klatek |
| `T`, potem `K` | strojenie dźwięku silnika (dla developera) |
| `Esc` | pauza |

Działa też pad, przewodowy i Bluetooth (Xbox, PlayStation, Switch Pro i inne). Przeglądarka zgłasza go dopiero po wciśnięciu
dowolnego przycisku. Lewa gałka: skręt, RT: gaz, LT: hamulec i wsteczny, A: ręczny, B: powrót na drogę, X: klakson lub syrena, Y: kamera,
LB: światła, RB: spojrzenie w tył, prawa gałka: obrót kamery, Start: pauza, Select: foto. Po menu chodzi się krzyżakiem lub gałką, LB i RB zmieniają auto.

W menu strzałki ← → zmieniają trasę, ↑ ↓ pojazd. Tryb jazdy, kamera, jakość obrazu i głośność są w „Ustawieniach”.
Nietypowy pad ustawisz przyciskiem „Pad” w menu albo w pauzie. Test: `node tools/pad_test.mjs`.
Gdy przycisk pada sam pulsuje (tryb turbo), gra go pomija i pisze w menu, który to; jeśli to gaz, przechodzi on na dolny przycisk.

Na telefonie i tablecie sterowanie dotykowe włącza się samo: drążek po lewej, gaz, hamulec, ręczny i klakson po prawej, przeciąganie obraca
kamerę. Na Androidzie gra przechodzi na pełny ekran w poziomie. Test: `node tools/touch_test.mjs`.

## Uruchomienie

```bash
npm install
npm run dev            # serwer deweloperski, http://127.0.0.1:5173
npm run build          # dist/
node tools/previews.mjs http://127.0.0.1:5173/      # zdjęcia tras do menu (public/previews), po zmianie trasy, przy włączonym npm run dev
node tools/readme_shots.mjs http://127.0.0.1:5173/  # zrzuty tras z wyścigu do README (docs/trasa-*.jpg, docs/title.jpg)
node tools/cars_shot.mjs http://127.0.0.1:5173/     # zdjęcie wszystkich aut do README (docs/auta.jpg)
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
- [Rapier](https://rapier.rs/) 0.21 (Apache-2.0): płoty, pachołki i kolizje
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
