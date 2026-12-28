# PROMPT WYMIAROWY — Fiat 125p Kombi „NOCNA POCZTA" (model 3D do gry)

Dokument do wklejenia jako brief przy (prze)budowie modelu w Blenderze (bpy, headless).
Wszystkie wymiary w **milimetrach**. Bazuje na danych katalogowych FSO/Fiat 125p Kombi
(dł. 4234, szer. 1630, wys. 1473, rozstaw osi 2506, zwis przedni 670, tylny 1056, tory 1298/1276)
oraz na układzie detali z arkusza referencyjnego `01_fiat_125p_kombi_rzuty_referencyjne.png`.

## Układ współrzędnych (mm)

- **X = 0** na zewnętrznej powierzchni przedniego zderzaka, rośnie w stronę tyłu (tył auta = 4234)
- **Z = 0** na poziomie ziemi, rośnie w górę
- **Y = 0** na osi symetrii; **+Y = strona lewa (kierowca)**, −Y = strona prawa
- Przeliczenie do skryptu (przód = +X, środek = 0): `x_skr = (2117 − X)/1000`, `y_skr = Y/1000`, `z_skr = Z/1000`

## 1. Gabaryty i podwozie

| element | wymiar |
|---|---|
| długość całkowita (zderzak–zderzak) | 4234 |
| szerokość nadwozia (max) | 1630 (Y ±815) |
| szerokość z lusterkami | 1685 |
| wysokość dachu | 1473 |
| rozstaw osi | 2506 (oś przednia X=670, tylna X=3176) |
| rozstaw kół przód / tył | 1298 (Y ±649) / 1276 (Y ±638) |
| zwis przedni / tylny | 670 / 1058 |
| prześwit pod podłogą | 170 |
| dolna krawędź progu | Z=260 |
| koło: opona Ø zewn. / szerokość | 600 (R=300) / 165 |
| felga | 13" (Ø 330) |
| środek koła | Z=300 |
| otwór nadkola | R=375 wokół środka koła (przód X 295–1045, tył X 2801–3551, góra Z=675) |
| kaptur koła (kołnierz nadkola) | szerokość 35 |

## 2. Nadwozie — profil boczny (Z od ziemi, X od zderzaka)

| element | X | Z |
|---|---|---|
| płaszczyzna nosa (panel przedni) | 28 | 330–800 |
| górna krawędź maski przy nosie | 28 | 800 |
| maska przy podszybiu | 1420 | 945 (crown +12 na osi) |
| linia okien (dół szyb bocznych) / beltline | 1560–3960 | 967 |
| górna krawędź drzwi / błotników | 1560–4160 | 985 |
| podszybie (dół szyby przedniej) | 1420 | 955 |
| góra szyby przedniej = początek dachu | 1920 | 1440 |
| dach (płaski) | 1920–3950 | 1450 (końce) / 1473 (oś, crown +23) |
| listwa chromowa linii okien | 1060–3980 | 940 |
| listwa czarna dolna (drzwi) | 1690–2790 (kończy się przed nadkolem tylnym) | 530 |
| tylna szyba: góra / dół | 3965 / 4170 | 1425 / 1020 |
| panel tylnej klapy | 4206 | 260–1020 |
| tylny zderzak (powierzchnia) | 4234 | — |

Szerokości: nadwozie w linii okien Y ±790; dach (róg rynny) Y ±700; szyba przednia:
dół Y ±700, góra Y ±640; szyba tylna Y ±545; maska między przetłoczeniami Y ±620.
Kąt szyby przedniej: ΔX 500 / ΔZ 485 ≈ 44°.

## 3. Szyby boczne i słupki (strona lewa, prawa lustrzana)

| okno | X dolne | X górne | Z |
|---|---|---|---|
| drzwi przednich | 1650–2260 | 1915–2260 (skośny przód wzdłuż słupka A) | 967–1385 |
| drzwi tylnych | 2350–2940 | 2350–2940 | 967–1385 |
| bagażnika (cargo) | 3100–3850 | 3100–3800 | 967–1385 |

Słupki: A — wzdłuż krawędzi szyby przedniej (szer. 95); B — X 2260–2350; C — X 2940–3100;
D — X 3700–3900 (zwężający się ku górze). Ramka szyby: uszczelka 20, wpuszczenie szkła 14.
Obróbki: listwy chromowane wokół szyb bocznych (10 szer.).

## 4. Drzwi

- szwy: X = 1600 (przód drzwi przednich), 2300 (szczelina między drzwiami, 22 szer.), 3010 (tył drzwi tylnych); pion Z 260–985, z wyjątkiem szwu 3010: Z 640–985 (bo schodzi w otwór nadkola tylnego)
- klamki chromowe: Z 880, dł. 130, wys. 30, gł. 30; oś: przednia X 2190, tylna X 2910 (Y ±818)
- zamek/kluczyk w klamce 55×18

## 5. Przód

| element | wymiar |
|---|---|
| atrapa (panel czarny) | 1020 × 205, środek Z=640, X=38; ramka chrom 10 |
| listwy atrapy | 4 chromowane poziome 960 × 10 |
| reflektor zewnętrzny | Ø 170, Y ±420, Z=640 |
| reflektor wewnętrzny | Ø 146, Y ±262, Z=640 |
| obwódki reflektorów | chrom Ø zew. +14, gł. 16 |
| kierunkowskaz | 105 × 70, Y ±590, Z=600, bursztyn |
| znaczek Fiat | 65 × 80, Y 0, Z=655 (czerwony + chrom) |
| zderzak przedni | śr. Z=470, 90 wys. × 55 głęb., skręca na narożnikach do X=1960, Y ±800 |
| listwa gumowa zderzaka | 32 × 16 na zewn. powierzchni |
| zderzaki ochronne | Y ±360, Z 425–615, 48 × 50, chrom |
| tablica (przód) | 420 × 110, środek Z=470, X=12 (na zderzaku) |
| wloty na masce | 2 × 5 szczelin 26 × 300, X 1050–1260, Y ±235 |
| wycieraczki | 2, wałki: (X 1455, Y +330) i (X 1455, Y +30); pióra 380, zaparkowane poziomo w stronę −Y, Z≈975 |

## 6. Tył

| element | wymiar |
|---|---|
| lampy tylne (para) | 110 szer. × 270 wys., Y ±655, Z 590–860: bursztyn 60 / czerwień 125 / biel 50, obwódka chrom 10 |
| tablica (tył) | 420 × 110, środek Z=700, na klapie |
| uchwyt klapy | 320 × 26 chrom, Z=885 |
| korek wlewu | Ø 88 chrom, X=−, na prawym tylnym błotniku (Y −455, Z=615 — jak na rysunku lub na klapie) |
| zderzak tylny + ochronne | jak przód, odbicie lustrzane |
| wycieraczka tylna | pióro 360 poziomo przy dolnej krawędzi szyby, Z 1040, silnik u góry |
| rura wydechowa | Ø 46, Y −380, Z=290, od X=4150 do 4245 |

## 7. Koła

- opona 165SR13: profil z zaokrąglonymi barkami, 2 rowki obwodowe (1,2 mm gł.), Ø 600
- felga stalowa 13": tarcza ciemna, rant chromowany, kołpacz chromowy (kopuła Ø 236, wys. 45), pierścień chrom Ø 310

## 8. Bagażnik dachowy i ładunek

| element | wymiar |
|---|---|
| rama (rura Ø 28) | X 2150–3600, Y ±470, Z=1540, narożniki R 90 |
| relingi boczne (Ø 22) | Y ±400, Z=1540 |
| poprzeczki | 5 × Ø 24 w X 2220, 2500, 2760, 3030, 3400 |
| nóżki (6) | Ø 24, X 2200, 2760, 3360, Y ±472, od Z=1455 do 1535 |
| reflektory-szperacze | 2, Ø 130, X 2200, Y ±420, Z=1610, chrom + szkło mleczne |
| pudła kartonowe (9) | 3 grupy: front X 2200–2620, środek 2620–3050, tył 3050–3550; Y ±400; wys. warstwy 260–280 + druga warstwa 200; góra ładunku Z≈2050 |
| sznurek | 2 taśmy 14 na pudło (krzyżowo), etykiety 130 × 100 |

## 9. Hierarchia (GLB / Three.js) — bez zmian

```
vehicle_fiat_125p
├── body_chassis (body_shell, greenhouse, details, plates, door_decals, wheel_wells)
├── wheel_front_L / wheel_front_R   (osie pod obrotem o Z = skręcanie, o Y = toczenie)
├── wheel_rear_L / wheel_rear_R
└── roof_rack (roof_rack_frame, packages_group → pkg_01, pkg_02, pkg_03)
```

## 10. Materiały (PBR, eksport do GLB)

paint (tekstura 1024 zmęczonej czerwieni), chrome, steel (ciemna stal), rubber, black (guma/uszczelka),
interior, glass (ciemne, alpha 0.93), lens_white / lens_amber / lens_red / lens_rev (emisja 0.10–0.14),
mirror, badge_red, cardboard (tekstura), string, label (tekstura), plate (tekstura „NOCNA POCZTA"),
decal (POCZTA + orzeł, RGBA), rack, ground.

## 11. Weryfikacja (obowiązkowa przed pokazaniem)

1. `--stage check`: bbox każdego obiektu (żadnych wierzchołków Z<0, Y poza ±0.85 poza lusterkiem, X poza 0–4.24).
2. Render ortograficzny boku w skali: dł. 4234 mm = 100% szerokości kadru; kontur nałożyć na
   `01_fiat_125p_kombi_rzuty_referencyjne.png` (panel SIDE) i sprawdzić: środek kół X=670/3176,
   linia okien Z=967, dach 1473, zderzaki na 0/4234.
3. Uwaga do arkusza: rysunek referencyjny jest ~16% wyższy w stosunku do długości niż katalog
   (H/L 0,40 vs 0,348). Obowiązuje katalog (1473); arkusz służy do układu detali, nie do wysokości.
4. Render 5 widoków (FRONT / SIDE / REAR / TOP / 3/4) + arkusze `fiat125p_arkusz.png`.
5. Statystyki: ~24–26 tys. wierzchołków, GLB < 2 MB, 19 materiałów.

## 12. Czego pilnować (lekcje z poprzedniej wersji)

- **Zwisy!** Poprzednia wersja miała 835/890 zamiast 670/1058 — to dawało „volvowy" wygląd.
  Oś przednia musi siedzieć 670 mm od zderzaka, a tył ma być długi.
- **Wysokość**: 1473, nie 1459; szerokość 1630, nie 1600.
- **Koła**: Ø 600 (nie 610) i nadkole R 375 (nie 400) — mniej „ciężarówki".
- Bevel w `bmesh` nie dziedziczy materiału — po bevel przypisać `material_index` na wszystkich
  ścianach dotkniętych wierzchołkami wyniku (inaczej ściany dostają domyślny materiał).
- `inset_region` na dużej n-gonowej czapce (tylna szyba) z `use_even_offset=True` potrafi
  wystrzelić wierzchołki (Z=−0.75!) — używać `use_even_offset=False`.
- Szyba czołowa: maska `|y| < 0.60`, nie zależna od szerokości dachu — inaczej szkło „owija"
  się na słupek A.
- Wykonać `compose_sheet.py` po renderach i obejrzeć arkusz przed oddaniem.
