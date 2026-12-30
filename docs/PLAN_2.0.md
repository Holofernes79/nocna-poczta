# Nocna Poczta 2.0 — plan do akceptacji

**Cel:** podnieść Nocną Pocztę z „ładnej gry przeglądarkowej" do poziomu odczuciowego −34° Endless Rally: kamera z kabiny, mgła i światło jako warstwa filmowa, dźwięk silnika i opon, dopracowane kombi z napisem POCZTA i paczkami na dachu.

**Punkt odniesienia:** https://imperatoranton.itch.io/minus-34 — bierzemy metodę, nie assety.
**Moodboard:** `docs/ref/moodboard-links.html` (wersja w repo, kadry podlinkowane do oryginału). Wersja offline z obrazami w środku oraz PDF są w pakiecie `eksport/Nocna-Poczta-2.0-dokumenty.zip`.

**Zasada nadrzędna:** nie przepisujemy działających modułów. Każda faza dokłada warstwę i musi zostawić grę uruchamialną z pliku (`npm run paczka` → `eksport/Nocna-Poczta.html`).

**Stan wyjściowy (zweryfikowany 2026-12-28/29):** gra działa z `file://` w jednym pliku, 3,05 MB, model kombi proceduralny z paczkami na dachu i osobnym materiałem `decal` na drzwi, regulator wydajności (5 poziomów, klawisz `F`).

---

## Faza 0 — warsztat pomiarowy (0,5 h)

**Co:** skrypt zrzutów `tools/shot.mjs` (Puppeteer + Chrome CDP: ustawia kamerę przez `debugSetFree`, robi PNG do `docs/shots/`), plus lista kontrolna przed/po każdej fazie.

**Pliki:** `tools/shot.mjs` (nowy), `docs/shots/` (nowy katalog).

**Kryterium wyjścia:** jedno polecenie `node tools/shot.mjs kabina-01` daje kadr 1280×800 w < 15 s i da się go porównać z referencją wzrokiem (vision_analyze), nie „na słowo".

**Ryzyko:** niskie. Bez tego reszta faz jest zgadywaniem.

---

## Faza 1 — kabina POV (największy zysk na jakość)

**Co:** kamera wewnątrz auta na wysokości oczu kierowcy; widoczna deska rozdzielcza, kierownica, lusterko wsteczne, przezroczysta szyba; cyfrowo-świecące zegary jako HUD (prędkość + obroty z fizyki); `C` przełącza: **pościg (domyślnie, decyzja D2)** → kabina → wysoki pościg → maska.

**Pliki:**
- `src/car/car.js` — dodać węzeł `cabinAnchor` (pusty Object3D) w miejscu oczu kierowcy; ekspozycja `car.cabin`.
- `src/game.js` — `updateCamera` obsługuje tryb `cabin` (FOV 62, lekki „head bob" od przyspieszeń, przechył od skrętu 1,5°).
- `src/ui/dash.js` (nowy) — rysuje zegary na canvas 512×256, `CanvasTexture` na quadzie deski; aktualizacja 10 Hz, nie co klatkę.
- `models/fiat125p/build_fiat125p.py` — bryła deski, kierownica (osobny węzeł, obrót wg `car.steer`), lusterko.

**Kryterium wyjścia:** z kabiny widać drogę, wskazówka prędkości pokrywa się z `car.forwardVel` (±1 km/h), kierownica kręci się z kołami, w pościgu nic się nie zmieniło; 60 fps w oknie 1280×800.

**Ryzyko:** średnie — model kombi może nie mieć wnętrza; wtedy deska i fotele to nowe bryły w Blenderze, ~1 dzień.

---

## Faza 2 — atmosfera: mgła, szyba, światło

**Co:** `FogExp2` w scenie (gęstość sterowana trybem: 0,012 noc / 0,028 zamieć); pełnoekranowa warstwa **szyby** (ShaderPass: krople, smugi od pędu, płatki osiadające), wycieraczki jako prosty shader ruchu; bloom przepisany pod „tunel światła" (próg 0,95 → 0,85, siła 0,55); winięta i ziarno już są w `FinalShader` — dostroić, nie dodawać nowych.

**Pliki:** `src/fx/post.js` (nowy pass `GlassPass`), `src/fx/glass.js` (nowy), `src/world/world.js` (mgła), `src/fx/fx.js` (stożki światła: dłuższe, mocniejsze przy mgle).

**Kryterium wyjścia:** na zrzucie z kabiny widoczny jest wyraźny stożek światła i krople na szybie; poza stożkiem scena gaśnie. Koszt: ≤ 2 ms/klatkę na poziomie `mid`.

**Ryzyko:** średnie — warstwa szyby potrafi „zjeść" czytelność drogi; limit: maks. 25% krycia ekranu.

---

## Faza 3 — dźwięk (połowa wrażenia)

**Co:** synteza WebAudio zamiast sampli: silnik (dwa oscylatory + filtr dolnoprzepustowy + szum, wysokość i barwa od obrotów), opony (szum modulowany poślizgiem), wiatr od prędkości, wycieraczki, radio (3 stacje: ambient / kolędy / cisza) z płynnym przejściem. `M` wycisza wszystko, suwak głośności już jest w pauzie.

**Pliki:** `src/audio/audio.js` (rozbudowa: `engine`, `tires`, `wind`, `radio`), `src/audio/radio.js` (nowy, 2–3 pętle ~40 s każda, generowane lub z nagrań CC0).

**Kryterium wyjścia:** jadąc, słychać różnicę między 20 a 60 km/h; poślizg słychać; żadne źródło nie trzaska przy zmianie scen; brak autoplay przed gestem użytkownika.

**Ryzyko:** średnie — synteza silnika bywa „piszcząca"; faza kończy się testem odsłuchowym, nie deklaracją.

---

## Faza 4 — kombi: napis POCZTA, paczki, kolor

**Co:** „POCZTA" na przednich drzwiach (osobny materiał `decal`, biały, lekko zużyty, czcionka jak w PRL-owskich oznaczeniach poczty); paczki na dachu — siatka i sznurek, kołysanie zależne od przyspieszeń (już jest animacja, dodać przechył), wypadanie przy dachowaniu; 3 warianty lakieru (wiśniowy / kość słoniowa / morski, wybór w pauzie); chrom zamiast dzisiejszego „matowego" połysku; tablica rejestracyjna.

**Pliki:** `models/fiat125p/build_fiat125p.py` (UV drzwi, decal tekstura w `tex/`), `src/car/car.js` (warianty lakieru, kołysanie paczek), `src/ui/ui.js` (wybór koloru w pauzie).

**Kryterium wyjścia:** na zrzucie z boku i z kabiny napis jest czytelny i nie rozciągnięty; paczki nie przenikają dachu przy maksymalnym przechyle; zmiana lakieru działa bez przeładowania sceny.

**Ryzyko:** niskie. Model już jest nasz, z paczkami i decalem.

---

## Faza 5 — wydajność i pakowanie

**Co:** poziomy wydajności (gotowe) dostrojone po Fazie 2: mgła i szyba to dodatkowy koszt, więc poziomy `low`/`min` muszą je upraszczać, nie wyłączać nastroju. Pakowanie jednoplikowe bez zmian (`npm run paczka`).

**Kryterium wyjścia:** 60 fps w oknie 1280×800 na Intel UHD 630 z włączoną mgłą i szybą na poziomie `mid`; ≥ 45 fps fullscreen; plik `eksport/Nocna-Poczta.html` < 6 MB; zero błędów konsoli.

**Ryzyko:** niskie — regulator już istnieje, tu tylko kalibracja.

---

## Faza 6 — QA i domknięcie

**Co:** 15-minutowa sesja bez błędu (skill `dogfood`), testy fizyki i mapy (`tools/physics_tune_test.mjs`, `tools/map_scan.mjs`) nadal zielone, README z nowymi klawiszami, zrzuty do `docs/`.

**Podpunkt D4 — tryb endless po finale:** po ósmej dostawie ekran końcowy dostaje przycisk „Jedź dalej — bez końca": generator dokłada odcinki drogi bez limitu (te same moduły `world/`, nowy `src/world/endless.js`), licznik przejechanych kilometrów zamiast liczby paczek. Warunek: tryb nie psuje zapisu stanu i nie rośnie w pamięci (stare odcinki zwalniane).

**Kryterium wyjścia:** pełna lista kontrolna: 8 dostaw do końca, pauza, zmiana kamery, zmiana języka, wybór lakieru, wyciszenie, tryb endless działa 10 min bez spadku FPS i bez wycieku pamięci — wszystko po otwarciu pliku z dysku.

---

## Decyzje (zatwierdzone 2026-12-29)

| # | Decyzja | Wpływ na plan |
|---|---|---|
| D1 | Model: **FSO Polonez Caro od miechh** (`sketchfab.com/3d-models/fso-polonez-caro-49bfa2e70f37445eb570fa421f1cfd41`) | **ZABLOKOWANE — patrz niżej** |
| D2 | Kamera domyślna: **zewnętrzna (pościg)**, kabina pod `C` | Faza 1 zmienia domyślny tryb; kabina wchodzi jako opcja, nie jako start |
| D3 | Dźwięk: **synteza WebAudio + muzyka** | Faza 3 rośnie o moduł radia z playlistą (2–3 pętle) |
| D4 | Po finale: **tryb endless** | Nowy podpunkt w Fazie 6 (generator trasy bez końca) |

### D1 — sprawdzone 2026-12-29, model jest niedostępny

Strona modelu Polonez Caro: **brak przycisku „Download 3D Model", brak pola licencji**, w komentarzach dwa pytania „można pobrać?" bez odpowiedzi. 246,4k trójkątów (za dużo na samochód w grze przeglądarkowej, nasze kombi ma ~30k).

To znaczy: **nie da się go legalnie pobrać ani użyć**. Ten sam autor ma natomiast **Fiat 125p sedan** (`01de3a195d6349519d84e472208c9e5e`, CC BY 4.0, 82,3k tri, z przyciskiem pobierania — wymaga darmowego konta Sketchfab).

Warianty do rozstrzygnięcia po powrocie:
- **B1**: użyty **Fiat 125p sedan** miechh (CC BY 4.0, 82,3k tri); koła z modelu proceduralnego; atrybucja „miechh, CC BY 4.0” w README/ASSETS. Przebudowa tyłu na kombi i wnętrze — późniejsze fazy.
- **B2**: zostawić nasz proceduralny model kombi i tylko go dopracować (bez zewnętrznego modelu).
- **B3**: napisać do autora Poloneza z prośbą o plik i licencję — czas nieokreślony, więc nie blokuje pracy nad resztą.

Rekomendacja: **B1 jako cel, B2 jako zabezpieczenie** — fazy 1–3 i 5 nie zależą od modelu, więc idą niezależnie, a auto podmieniamy na końcu za jedną warstwę `car.js`.

---


## Czego ten plan NIE robi (YAGNI)

Multiplayer, tuning mechaniczny, nowe mapy, tryb kariery, mobilki, edytor. Jedna noc, jedna droga, jedno auto — dopracowane.
