// Ten vehicles measured from the orthographic sheets, plus the CC BY sedan.
// px: f/r/g = front, rear and ground line on the side view; every [x, y] below
// is in the same pixel space and is scaled to the printed length.
// Physics: mass kg, P kW, vmax km/h, cg = height of the centre of gravity (m),
// cgf = share of weight on the front axle, mu = tyre grip on dry asphalt,
// freq = ride frequency (Hz), arb = anti-roll (0..1), lock = max steer (deg).

const wheelStyle = { steel: 0x8d9094, cream: 0xe3dcc6, chrome: 0xc9ced4 };

export const CARS = [
  {
    id: 'fiat125p', name: 'Fiat 125p', year: 1975, glb: true, colors: [0xd9b13c],
    L: 4.226, W: 1.625, H: 1.44, wb: 2.505, wr: 0.3, tr: 1.3,
    phys: { mass: 1080, P: 78, vmax: 155, drive: 'rwd', cg: 0.5, cgf: 0.53, mu: 0.98, freq: 1.55, zeta: 0.34, arb: 0.5, lock: 36, brake: 1.0, surf: { snow: 1.0, sand: 0.9 } }, snd: 'r4', trait: { pl: 'Złoty środek: równy i przewidywalny', en: 'The all-rounder' },
    roof: { y: 1.445, z: -0.25, w: 1.0, l: 1.5 },
  },
  {
    id: 'kombi', name: 'Fiat 125p Kombi', year: 1978, colors: [0xc0251d, 0xe8e2d0, 0x2f5f8a, 0x4c6b3a], L: 4.235, W: 1.625, H: 1.44, wb: 2.505, wr: 0.3, tr: 1.3,
    phys: { mass: 1150, P: 78, vmax: 148, drive: 'rwd', cg: 0.54, cgf: 0.49, mu: 0.97, freq: 1.5, zeta: 0.33, arb: 0.46, lock: 36, brake: 0.98, surf: { snow: 1.02, sand: 0.92 } }, snd: 'r4', trait: { pl: 'Dużo miejsca, tył lubi wyjechać', en: 'Roomy, tail-happy' },
    px: { f: 81, r: 887, g: 364 }, wheels: [206, 686], sill: 312, arch: 1.2,
    deck: [[81, 262], [84, 232], [92, 214], [180, 200], [290, 187], [368, 188], [640, 189], [840, 191], [868, 203], [880, 235], [887, 262]],
    cab: { a: [288, 186], b: [368, 97], c: [788, 96], d: [866, 200], top: 88, w: 0.79 }, win: [[330, 487], [499, 660], [672, 846]], rearGlass: 1,
    seat: 470, rim: 'steel', face: 'fiat125', tail: 'kombi', bumper: 'chrome', handles: [500, 672], line: 238, rack: { z0: 400, z1: 780 },
  },
  {
    id: 'maluch', name: 'Fiat 126p', year: 1980, colors: [0xe89a1c, 0xc7352b, 0xe9e4d2, 0x3d7a4e], L: 3.054, W: 1.377, H: 1.335, wb: 1.84, wr: 0.26, tr: 1.15,
    phys: { mass: 640, P: 27, vmax: 112, drive: 'rwd', cg: 0.47, cgf: 0.4, mu: 0.93, freq: 1.9, zeta: 0.3, arb: 0.3, lock: 38, brake: 0.95, surf: { snow: 1.1, sand: 0.85, bruk: 0.94 } }, snd: 'r2', trait: { pl: 'Lekki i zwrotny, mało mocy', en: 'Light, nimble, slow' },
    px: { f: 107, r: 833, g: 384 }, wheels: [230, 678], sill: 330, arch: 1.17,
    deck: [[107, 300], [110, 250], [120, 222], [200, 199], [292, 181], [385, 186], [640, 190], [760, 204], [812, 222], [826, 260], [833, 300]],
    cab: { a: [288, 181], b: [385, 80], c: [668, 78], d: [806, 218], top: 68, w: 0.8 }, win: [[330, 545], [560, 735]], rearGlass: 1,
    seat: 468, rim: 'steel', face: 'maluch', tail: 'maluch', bumper: 'chrome', handles: [550], line: 250, rack: { z0: 410, z1: 640 },
  },
  {
    id: 'polonez', name: "FSO Polonez MR'78", year: 1978, colors: [0xb82a22, 0x5c1720, 0xd8d3c4, 0x39546e], L: 4.272, W: 1.65, H: 1.42, wb: 2.509, wr: 0.3, tr: 1.31,
    phys: { mass: 1140, P: 88, vmax: 162, drive: 'rwd', cg: 0.49, cgf: 0.52, mu: 1.03, freq: 1.7, zeta: 0.38, arb: 0.62, lock: 34, brake: 1.05, surf: { snow: 0.93, sand: 0.86 } }, snd: 'r4', trait: { pl: 'Najszybszy na asfalcie', en: 'Fastest on tarmac' },
    px: { f: 65, r: 910, g: 361 }, wheels: [216, 719], sill: 300, arch: 1.17,
    deck: [[65, 262], [68, 236], [90, 200], [180, 184], [290, 166], [415, 172], [690, 170], [850, 166], [888, 184], [898, 230], [910, 262]],
    cab: { a: [286, 166], b: [415, 88], c: [690, 86], d: [856, 166], top: 78, w: 0.76 }, win: [[350, 508], [522, 668], [680, 760]], rearGlass: 1,
    seat: 488, rim: 'steel', face: 'polonez', tail: 'polonez', bumper: 'black', band: [238, 262], handles: [522, 680], rack: { z0: 440, z1: 680 },
  },
  {
    id: 'syrena', name: 'FSO Syrena 105', year: 1974, colors: [0x7fb0c9, 0xd9d2b6, 0x9a3a30, 0x8aa06a], L: 4.04, W: 1.56, H: 1.53, wb: 2.3, wr: 0.31, tr: 1.2,
    phys: { mass: 950, P: 40, vmax: 122, drive: 'fwd', cg: 0.55, cgf: 0.6, mu: 0.9, freq: 1.4, zeta: 0.28, arb: 0.25, lock: 34, brake: 0.88, surf: { snow: 1.12, sand: 0.95 } }, snd: 'dwusuw', trait: { pl: 'Przedni napęd ciągnie na śniegu, buja w zakrętach', en: 'Front drive, great on snow' },
    px: { f: 88, r: 889, g: 385 }, wheels: [234, 699], sill: 335, arch: 1.12, round: 1,
    deck: [[88, 300], [92, 262], [105, 235], [150, 208], [240, 190], [328, 181], [400, 184], [640, 184], [745, 190], [820, 208], [868, 246], [882, 280], [889, 305]],
    cab: { a: [322, 181], b: [396, 108], c: [676, 106], d: [752, 190], top: 88, w: 0.78 }, win: [[350, 548], [562, 716]], rearGlass: 1, fenders: 1,
    seat: 470, rim: 'cream', face: 'syrena', tail: 'syrena', bumper: 'chrome', handles: [536], line: 236, rack: { z0: 420, z1: 670 },
  },
  {
    id: 'bosto', name: 'FSO Syrena Bosto', year: 1976, colors: [0xcbbda2, 0x7fa0a8, 0xb8883c, 0xe5e0d2], L: 4.035, W: 1.53, H: 1.82, wb: 2.3, wr: 0.3, tr: 1.2,
    phys: { mass: 1010, P: 40, vmax: 108, drive: 'fwd', cg: 0.66, cgf: 0.52, mu: 0.88, freq: 1.45, zeta: 0.3, arb: 0.36, lock: 34, brake: 0.86, surf: { snow: 1.1, sand: 0.95 } }, snd: 'dwusuw', trait: { pl: 'Kryta paka chroni paczki', en: 'Covered bed keeps parcels safe' },
    px: { f: 107, r: 872, g: 384 }, wheels: [248, 702], sill: 334, arch: 1.13, round: 1,
    deck: [[107, 302], [111, 264], [124, 236], [170, 212], [250, 196], [336, 187], [420, 190], [540, 190], [860, 190], [866, 260], [872, 305]],
    cab: { a: [332, 187], b: [402, 116], c: [532, 110], d: [540, 190], top: 104, w: 0.78 }, win: [[360, 520]], fenders: 1,
    box: { z0: 533, z1: 857, y0: 190, y1: 54, w: 0.97, ribs: 5, win2: 1 }, seat: 462, rim: 'cream', face: 'syrena', tail: 'van', bumper: 'chrome', handles: [512], line: 238, cover: 0.55,
  },
  {
    id: 'warszawa', name: 'FSO Warszawa M20', year: 1957, colors: [0xd9cfae, 0x39423a, 0x6f8fa3, 0x7a2f28], L: 4.665, W: 1.695, H: 1.64, wb: 2.7, wr: 0.34, tr: 1.36,
    phys: { mass: 1350, P: 58, vmax: 128, drive: 'rwd', cg: 0.58, cgf: 0.5, mu: 0.88, freq: 1.25, zeta: 0.3, arb: 0.28, lock: 33, brake: 0.86, surf: { snow: 1.04, bruk: 1.05, sand: 0.95 } }, snd: 'dolny', trait: { pl: 'Ciężka i miękka, płynie po bruku', en: 'Heavy and soft' },
    px: { f: 63, r: 910, g: 384 }, wheels: [207, 713], sill: 330, arch: 1.1, round: 1,
    deck: [[63, 306], [68, 262], [80, 228], [110, 203], [200, 188], [340, 171], [420, 178], [680, 180], [780, 200], [850, 232], [886, 266], [902, 296], [910, 312]],
    cab: { a: [336, 171], b: [400, 104], c: [640, 98], d: [800, 206], top: 81, w: 0.76 }, win: [[362, 478], [492, 604], [616, 690]], rearGlass: 0.62, fenders: 1,
    seat: 448, rim: 'chrome', face: 'warszawa', tail: 'warszawa', bumper: 'chrome', handles: [486, 612], line: 232, rack: { z0: 410, z1: 630 },
  },
  {
    id: 'nysa', name: 'ZSD Nysa 522', year: 1979, colors: [0xe6dcba, 0xf0ece0, 0xd8cfae], color2: [0x2f69a5, 0xa8322a, 0x4d7a4a], L: 4.5, W: 1.76, H: 2.125, wb: 2.7, wr: 0.34, tr: 1.4,
    phys: { mass: 1650, P: 62, vmax: 108, drive: 'rwd', cg: 0.74, cgf: 0.5, mu: 0.86, freq: 1.5, zeta: 0.34, arb: 0.5, lock: 36, brake: 0.85, surf: { snow: 0.98, sand: 0.95 } }, snd: 'dolny', trait: { pl: 'Mikrobus, wysoki środek ciężkości', en: 'Minibus, high centre of gravity' },
    px: { f: 855, r: 105, g: 407 }, wheels: [746, 285], sill: 356, arch: 1.12, round: 1,
    deck: [[855, 340], [852, 290], [846, 238], [812, 214], [776, 198], [700, 196], [300, 196], [116, 196], [108, 250], [105, 340]],
    cab: { a: [806, 206], b: [748, 84], c: [128, 80], d: [114, 196], top: 60, w: 0.9 }, win: [[665, 762], [540, 652], [414, 527], [288, 401], [150, 275]], rearGlass: 0.8, van: 1, two: 300, hatch: 1,
    seat: 660, rim: 'cream', face: 'nysa', tail: 'van', bumper: 'chrome', handles: [650], line: 200, rack: { z0: 600, z1: 200 },
  },
  {
    id: 'zuk', name: 'FSC Żuk A-06', year: 1976, colors: [0x6f9dbb, 0x4e6a4a, 0xd7cda9, 0xb0482c], L: 4.315, W: 1.82, H: 2.14, wb: 2.7, wr: 0.34, tr: 1.44,
    phys: { mass: 1550, P: 62, vmax: 104, drive: 'rwd', cg: 0.76, cgf: 0.48, mu: 0.87, freq: 1.65, zeta: 0.36, arb: 0.58, lock: 37, brake: 0.86, surf: { snow: 1.03, bruk: 1.03, sand: 1.0 } }, snd: 'dolny', trait: { pl: 'Wół roboczy, sztywny i pojemny', en: 'Workhorse' },
    px: { f: 848, r: 105, g: 400 }, wheels: [741, 274], sill: 342, arch: 1.15,
    deck: [[848, 330], [846, 250], [842, 214], [806, 178], [760, 180], [500, 182], [112, 182], [107, 250], [105, 330]],
    cab: { a: [806, 178], b: [748, 72], c: [124, 66], d: [110, 182], top: 46, w: 0.92 }, win: [[640, 762], [440, 610], [270, 425]], rearGlass: 0.8, van: 1,
    seat: 648, rim: 'steel', face: 'zuk', tail: 'van', bumper: 'body', handles: [628, 432], line: 226, rack: { z0: 580, z1: 180 },
  },
  {
    id: 'tarpan', name: 'Tarpan 233', year: 1977, colors: [0x71864a, 0xb9a878, 0x8c3f2c, 0x5a7f92], L: 4.32, W: 1.75, H: 2.1, wb: 2.7, wr: 0.34, tr: 1.4,
    phys: { mass: 1420, P: 66, vmax: 116, drive: 'rwd', cg: 0.68, cgf: 0.52, mu: 0.88, freq: 1.8, zeta: 0.36, arb: 0.5, lock: 36, brake: 0.9, surf: { snow: 0.94, grass: 1.12, sand: 1.12, bruk: 1.0 } }, snd: 'dolny', trait: { pl: 'Pikap z plandeką, dobry w terenie', en: 'Pickup, happy off-road' },
    px: { f: 79, r: 909, g: 385 }, wheels: [215, 714], sill: 306, arch: 1.18,
    deck: [[79, 290], [82, 220], [96, 190], [170, 178], [256, 168], [340, 172], [508, 176], [520, 182], [900, 182], [906, 240], [909, 290]],
    cab: { a: [252, 168], b: [336, 78], c: [500, 74], d: [512, 174], top: 63, w: 0.84 }, win: [[290, 482]], canvas: { z0: 522, z1: 894, y0: 184, y1: 40 },
    seat: 420, rim: 'steel', face: 'tarpan', tail: 'pickup', bumper: 'black', handles: [478], line: 225, cover: 0.7,
  },
  {
    id: 'honker', name: 'Tarpan Honker 4x4', year: 1988, colors: [0x5a6242, 0x8a7a55, 0x4a5560, 0x7a2e24], L: 4.625, W: 1.87, H: 2.04, wb: 2.82, wr: 0.38, tr: 1.5,
    phys: { mass: 1780, P: 84, vmax: 126, drive: 'awd', cg: 0.76, cgf: 0.52, mu: 0.88, freq: 1.7, zeta: 0.4, arb: 0.5, lock: 34, brake: 0.95, surf: { snow: 1.2, grass: 1.25, sand: 1.3, water: 1.2, bruk: 1.02 } }, snd: 'diesel', trait: { pl: 'Napęd 4x4, śnieg i piach mu niestraszne', en: '4x4, unstoppable off-road' },
    px: { f: 857, r: 150, g: 407, L: 4.27, off: -0.02 }, wheels: [733, 276], sill: 312, arch: 1.17,
    deck: [[857, 296], [854, 232], [832, 206], [760, 198], [688, 194], [600, 196], [300, 196], [156, 196], [152, 240], [150, 296]],
    cab: { a: [692, 195], b: [616, 80], c: [170, 72], d: [156, 196], top: 50, w: 0.88 }, win: [[498, 640], [400, 482], [290, 388], [178, 276]], rearGlass: 0.6, van: 1,
    seat: 520, rim: 'steel', face: 'honker', tail: 'honker', bumper: 'black', handles: [495, 405], spare: 1, snorkel: 1, rack: { z0: 480, z1: 200 },
  },
];
export const RIMS = wheelStyle;
export const carById = (id) => CARS.find((c) => c.id === id) || CARS[0];

// side view -> metres (z forward, y up)
export function frame(s) {
  const p = s.px, L = p.L || s.L, k = L / Math.abs(p.r - p.f), off = p.off || 0;
  return { Z: (x) => L / 2 - ((x - p.f) / (p.r - p.f)) * L + off, Y: (y) => (p.g - y) * k, k };
}
// axle positions measured from the middle of the car
export function axles(s) { if (s.glb) return [s.zf ?? 1.29, s.zr ?? -1.215]; const f = frame(s), a = f.Z(s.wheels[0]), b = f.Z(s.wheels[1]), m = (a + b) / 2; return [m + s.wb / 2, m - s.wb / 2]; }
