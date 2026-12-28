# Fiat 125p Kombi „NOCNA POCZTA" — model 3D (Blender → GLB)

Model zbudowany proceduralnie w Blenderze 5.3 (skrypt `build_fiat125p.py`, tryb headless)
**według `WYMIARY-PROMPT.md`**: wszystkie pozycje podane w milimetrach w układzie
X=0 na przednim zderzaku (→ 4234), Z=0 ziemia, Y=0 oś symetrii (+Y = lewa/kierowca),
przeliczane na scenę Blenderową funkcjami `SX()`, `M()`, `P()` (przód = +X, środek = 0).

## Wymiary (katalogowe FSO 125p Kombi)

| wymiar | wartość |
|---|---|
| długość / szerokość / wysokość | 4234 / 1630 / 1473 mm (z lusterkami 1685) |
| rozstaw osi | 2506 mm (oś przednia X=670, tylna X=3176) |
| zwis przedni / tylny | 670 / 1058 mm |
| rozstaw kół przód / tył | 1298 / 1276 mm |
| koła | opona Ø 600 × 165 mm, felga 13", środek Z=300 |
| otwór nadkola | R 375 (przód X 295–1045, tył X 2801–3551) |
| prześwit / próg | 170 / 260 mm |
| linia okien / dach | 967 / 1450–1473 mm |
| szyba przednia | 1420→1920, 955→1440 (≈44°) |
| szyba tylna | 3950→4170, 1450→1020 |

## Pliki

| plik | opis |
|---|---|
| `fiat125p_kombi.blend` | projekt Blender (model + studio + kamera) |
| `fiat125p_kombi.glb` | eksport glTF-Binary dla Three.js (19 materiałów, 5 tekstur w pliku, 1,62 MB) |
| `fiat125p_arkusz.png` | arkusz 5 widoków: FRONT / SIDE (LEFT) / REAR / TOP / 3/4 |
| `renders/` | pojedyncze rendery (front, side, rear, top, hero) |
| `tex/` | tekstury: lakier, karton, tablica „NOCNA POCZTA", decal POCZTA, etykieta |
| `WYMIARY-PROMPT.md` | pełna specyfikacja wymiarowa (prompt), wg której budowany jest model |
| `build_fiat125p.py` | źródło geometrii (parametryczne, mm w układzie spec) |
| `build_fiat125p_v1_old.py` | poprzednia wersja (bez wymiarów katalogowych) — archiwum |
| `tex_gen.py` | generator tekstur (PIL + numpy) |
| `compose_sheet.py` | składa arkusz 5 widoków |

## Forma nadwozia (przeróbka 2)

- **plan**: zwężenie ku nosowi (34 mm/stronę od X=1500) i ku tyłowi (26 mm od X=3900) — widoczne w TOP
- **przekrój boku** (`side_y_mm`): próg schowany (0.964 szer.), wybrzuszenie („brzuch”) do 1.002 na wys. 0.60–0.855, **załamanie** (crease) 0.855–0.875, bark 0.996 + promień 58
- **nadkola**: flara błotnika +15 mm wokół osi (620 mm zasięgu, cos²) i **rolowany kołnierz** otworu (r 32→54 mm)
- **maska**: przetłoczenie (uskok 14 mm) między maską a błotnikami na 0.72 szerokości, maska +3 mm wyżej od błotnika
- **kabina**: krzywe tumblehome (t^1.30 + 4 mm bulge), podłużny łuk dachu (+10 mm), poprzeczna korona 12 mm, dach 1450–1472 mm
- **szyby**: okno bagażnika 3100–3850 (słupek D ~150 mm + pochyła klapa)

## Hierarchia w GLB (zgodna ze schematem Three.js)

```
vehicle_fiat_125p
├── body_chassis            (body_shell, greenhouse, glazing, details, plates, door_decals, wheel_wells)
├── wheel_front_L           → skręcanie: obrót o Z, toczenie: obrót o Y (przód +X)
├── wheel_front_R
├── wheel_rear_L
├── wheel_rear_R
└── roof_rack
    ├── roof_rack_frame
    └── packages_group
        ├── pkg_01
        ├── pkg_02
        └── pkg_03
```

`pkg_01..03` mają własne originy na poziomie podłogi bagażnika (Z=1560) w osi X
środka swojej grupy — można nimi animować (podskoki ładunku).

## Statystyki

- Blender: 25 691 wierzchołków / 25 468 ścian (15 obiektów-mesh)
- GLB: 34937 wierzchołków (rozbicie na twarde krawędzie/materiały), 19 materiałów, 5 obrazów, 1.62 MB
- szyby boczne i szyba klapy: osobny obiekt `glazing` (czarna ramka + szkło, siatka 3×4 na okno, powierzchnia y(z) zgodna z tumblehome 90 mm) — równe krawędzie, bez „schodków”
- ładunek: 9 pudeł w 3 grupach, góra Z≈2041

## Podpięcie w grze

Gra ładuje model z `public/models/fiat125p_kombi.glb` (`src/car/car.js`, `GLTFLoader`):

```bash
cp ~/Developer/nocna-poczta/models/fiat125p/fiat125p_kombi.glb ~/Developer/nocna-poczta/public/models/
```

- koła: węzły `wheel_front_L/R`, `wheel_rear_L/R` — `pivot.rotation.y` = skręcanie, `wheel_*_mesh.rotation.z` = toczenie
- ładunek: `pkg_01..03` — podskoki w `Car.update()` (amplituda od prędkości i terenu)
- światła: `lens_white` → emisja 2.0 + spoty w `chassis`; `lens_red` (klon) → emisja rośnie przy hamowaniu (`tailMat`)
- lusterka: `envMap` (cubemapa `makeCarEnv`) na `paint`, `chrome`, `mirror`, `glass`, `rack`, `steel`
- podgląd w grze: `node tools/gltfview.mjs /tmp/gltf` (vite na 5173 + Chrome z CDP na 9222)

## Przebudowa

```bash
cd ~/Developer/nocna-poczta/models/fiat125p
python3 tex_gen.py                                                        # tekstury
/Applications/Blender.app/Contents/MacOS/Blender --background \
  --python build_fiat125p.py -- --stage final                             # model + GLB + rendery
python3 compose_sheet.py                                                  # arkusz
```

`--stage preview` — szybkie podglądy (hero/front/rear), `--stage check` — bounding-boxy
wszystkich obiektów (sanity check: żadnych wierzchołków Z<0, długość 4.234, szerokość 1.630).

## Uwagi dla gry

- Lakier: tekstura 1024 px, box-projection, powtarza się co ~1,8 m.
- Szyby półprzezroczyste (alpha 0.93), wnętrze nie jest modelowane.
- Lampa reflektora `lens_white` ma emisję 0.10 — w grze można podbić emisyjność (światła nocne).
- Współrzędne w skrypcie są w układzie specyfikacji (mm); zmiana wymiaru = edycja stałej
  na górze pliku (`AX_F_X`, `ROOF_Z`, `TRACK_F`, `HALF_W`, `COWL_X`, `ROOF_FRONT_X` itd.).
- Tablice wystają 10 mm przed zderzaki (całkowita długość z tablicami 4,254 m; zderzaki 4,234 m).
