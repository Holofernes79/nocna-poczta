// Eleven vehicles measured from the orthographic sheets, all modelled for this game.
// px: f/r/g = front, rear and ground line on the side view; every [x, y] below
// is in the same pixel space and is scaled to the printed length.
// Physics: mass kg, P kW, vmax km/h, cg = height of the centre of gravity (m),
// cgf = share of weight on the front axle, mu = tyre grip on dry asphalt,
// freq = ride frequency (Hz), arb = anti-roll (0..1), lock = max steer (deg).

const wheelStyle = { steel: 0x8d9094, cream: 0xe3dcc6, chrome: 0xc9ced4 };

export const CARS = [
  {
    id: 'fiat125p', cc: '1.5', name: 'Fiat 125p', year: 1975, colors: [0xd9b13c, 0xb02c22, 0xdfe0d8, 0x35536e],
    L: 4.226, W: 1.625, H: 1.44, wb: 2.505, wr: 0.29, tr: 1.32, tw: 0.175,
    phys: { mass: 1080, P: 78, vmax: 155, drive: 'rwd', cg: 0.5, cgf: 0.53, mu: 0.98, freq: 1.55, zeta: 0.34, arb: 0.5, lock: 36, brake: 1.0, surf: { snow: 1.0, sand: 0.9 } }, snd: 'r4', trait: { pl: 'Złoty środek: równy i przewidywalny', en: 'The all-rounder' },
    px: { f: 171.5, r: 1311, g: 726.8 }, wheels: [347.7, 1028.4],
    rim: 'cap', rimR: 0.66, disc: 0x74787a, slits: 8, capR: 0.6,
  },
  {
    id: 'kombi', cc: '1.5', name: 'Fiat 125p Kombi', year: 1978, colors: [0xb02c22, 0xe8e2d0, 0x2f5f8a, 0x4c6b3a], L: 4.235, W: 1.625, H: 1.44, wb: 2.505, wr: 0.29, tr: 1.32, tw: 0.175,
    phys: { mass: 1150, P: 78, vmax: 148, drive: 'rwd', cg: 0.54, cgf: 0.49, mu: 0.97, freq: 1.5, zeta: 0.33, arb: 0.46, lock: 36, brake: 0.98, surf: { snow: 1.02, sand: 0.92 } }, snd: 'r4', trait: { pl: 'Dużo miejsca, tył lubi wyjechać', en: 'Roomy, tail-happy' },
    px: { f: 171.5, r: 1311, g: 726.8 }, wheels: [347.7, 1028.4],
    rim: 'cap', rimR: 0.66, disc: 0x74787a, slits: 8, capR: 0.6,
  },
  {
    id: 'maluch', cc: '0.65', name: 'Fiat 126p', year: 1980, colors: [0xdc921d, 0xc7352b, 0xe9e4d2, 0x3d7a4e], L: 3.054, W: 1.377, H: 1.335, wb: 1.84, wr: 0.247, tr: 1.18, tw: 0.155,
    phys: { mass: 640, P: 27, vmax: 112, drive: 'rwd', cg: 0.47, cgf: 0.4, mu: 0.93, freq: 1.9, zeta: 0.3, arb: 0.3, lock: 38, brake: 0.95, surf: { snow: 1.1, sand: 0.85, bruk: 0.94 } }, snd: 'r2', trait: { pl: 'Lekki i zwrotny, mało mocy', en: 'Light, nimble, slow' },
    px: { f: 208, r: 1236, g: 755.5 }, wheels: [384, 1007],
    rim: 'slots', hub: 0x9a9ea0,
  },
  {
    id: 'polonez', cc: '1.5', name: "FSO Polonez MR'78", year: 1978, colors: [0xa62b21, 0x5c1720, 0xd8d3c4, 0x39546e], L: 4.272, W: 1.65, H: 1.42, wb: 2.509, wr: 0.295, tr: 1.36,
    phys: { mass: 1140, P: 88, vmax: 162, drive: 'rwd', cg: 0.49, cgf: 0.52, mu: 1.03, freq: 1.7, zeta: 0.38, arb: 0.62, lock: 34, brake: 1.05, surf: { snow: 0.93, sand: 0.86 } }, snd: 'r4', trait: { pl: 'Najszybszy na asfalcie', en: 'Fastest on tarmac' },
    px: { f: 153, r: 1344, g: 723 }, wheels: [361, 1075],
    rim: 'slots',
  },
  {
    id: 'syrena', cc: '0.84', name: 'FSO Syrena 105', year: 1974, colors: [0x7fb0c9, 0xd9d2b6, 0x9a3a30, 0x8aa06a], L: 4.04, W: 1.56, H: 1.53, wb: 2.3, wr: 0.308, tr: 1.22, tw: 0.165,
    phys: { mass: 950, P: 40, vmax: 122, drive: 'fwd', cg: 0.55, cgf: 0.6, mu: 0.9, freq: 1.4, zeta: 0.28, arb: 0.25, lock: 34, brake: 0.88, surf: { snow: 1.12, sand: 0.95 } }, snd: 'dwusuw', trait: { pl: 'Przedni napęd ciągnie na śniegu, buja w zakrętach', en: 'Front drive, great on snow' },
    px: { f: 187, r: 1311, g: 757 }, wheels: [388, 1045],
    rim: 'cap', rimR: 0.67,
  },
  {
    id: 'bosto', cc: '0.84', name: 'FSO Syrena Bosto', year: 1976, colors: [0xcbbda2, 0x7fa0a8, 0xb8883c, 0xe5e0d2], L: 4.035, W: 1.53, H: 1.82, wb: 2.3, wr: 0.305, tr: 1.2, tw: 0.165,
    phys: { mass: 1010, P: 40, vmax: 108, drive: 'fwd', cg: 0.66, cgf: 0.52, mu: 0.88, freq: 1.45, zeta: 0.3, arb: 0.36, lock: 34, brake: 0.86, surf: { snow: 1.1, sand: 0.95 } }, snd: 'dwusuw', trait: { pl: 'Kryta paka chroni paczki', en: 'Covered bed keeps parcels safe' },
    px: { f: 183, r: 1290, g: 757 }, wheels: [388, 1045],
    rim: 'cap', rimR: 0.67, disc: 0xb9a886, box: 1, cover: 0.55,
  },
  {
    id: 'warszawa', cc: '2.1', name: 'FSO Warszawa M20', year: 1957, colors: [0xd9cfae, 0x39423a, 0x6f8fa3, 0x7a2f28], L: 4.665, W: 1.695, H: 1.64, wb: 2.7, wr: 0.336, tr: 1.38, tw: 0.175,
    phys: { mass: 1350, P: 58, vmax: 128, drive: 'rwd', cg: 0.58, cgf: 0.5, mu: 0.88, freq: 1.25, zeta: 0.3, arb: 0.28, lock: 33, brake: 0.86, surf: { snow: 1.04, bruk: 1.05, sand: 0.95 } }, snd: 'dolny', trait: { pl: 'Ciężka i miękka, płynie po bruku', en: 'Heavy and soft' },
    px: { f: 145.8, r: 1343.9, g: 755.8 }, wheels: [345.2, 1067.7],
    rim: 'cap', rimR: 0.68, disc: 0xc9bc9c,
  },
  {
    id: 'nysa', cc: '2.1', name: 'ZSD Nysa 522', year: 1979, colors: [0xe6dcba, 0xf0ece0, 0xd8cfae], color2: [0x35668f, 0xa8322a, 0x4d7a4a], L: 4.5, W: 1.76, H: 2.125, wb: 2.7, wr: 0.342, tr: 1.42, tw: 0.185,
    phys: { mass: 1650, P: 62, vmax: 108, drive: 'rwd', cg: 0.74, cgf: 0.5, mu: 0.86, freq: 1.5, zeta: 0.34, arb: 0.5, lock: 36, brake: 0.85, surf: { snow: 0.98, sand: 0.95 } }, snd: 'dolny', trait: { pl: 'Mikrobus, wysoki środek ciężkości', en: 'Minibus, high centre of gravity' },
    px: { f: 233.5, r: 1297.4, g: 789.4 }, wheels: [387.1, 1040.6],
    rim: 'cap', rimR: 0.63, disc: 0xcfc6a8,
  },
  {
    id: 'zuk', cc: '2.1', name: 'FSC Żuk A-06', year: 1976, colors: [0x6f9dbb, 0x4e6a4a, 0xd7cda9, 0xb0482c], L: 4.315, W: 1.82, H: 2.14, wb: 2.7, wr: 0.345, tr: 1.48, tw: 0.185,
    phys: { mass: 1550, P: 62, vmax: 104, drive: 'rwd', cg: 0.76, cgf: 0.48, mu: 0.87, freq: 1.65, zeta: 0.36, arb: 0.58, lock: 37, brake: 0.86, surf: { snow: 1.03, bruk: 1.03, sand: 1.0 } }, snd: 'dolny', trait: { pl: 'Wół roboczy, sztywny i pojemny', en: 'Workhorse' },
    px: { f: 245, r: 1295, g: 779 }, wheels: [396, 1056],
    rim: 'steel5', rimR: 0.62, disc: 0x9c968a,
  },
  {
    id: 'tarpan', cc: '2.1', name: 'Tarpan 233', year: 1977, colors: [0x76804f, 0xb9a878, 0x8c3f2c, 0x5a7f92], L: 4.32, W: 1.75, H: 2.1, wb: 2.7, wr: 0.35, tr: 1.44, tw: 0.2,
    phys: { mass: 1420, P: 66, vmax: 116, drive: 'rwd', cg: 0.68, cgf: 0.52, mu: 0.88, freq: 1.8, zeta: 0.36, arb: 0.5, lock: 36, brake: 0.9, surf: { snow: 1.03, grass: 1.12, sand: 1.12, bruk: 1.0 } }, snd: 'dolny', trait: { pl: 'Pikap z plandeką, dobry w terenie', en: 'Pickup, happy off-road' },
    px: { f: 168, r: 1342, g: 757 }, wheels: [361.3, 1069.7],
    rim: 'steel5', rimR: 0.62, disc: 0x8d8474, cover: 0.7,
  },
  {
    id: 'honker', cc: '2.5', name: 'Tarpan Honker 4x4', year: 1988, colors: [0x5b5e42, 0x8a7a55, 0x4a5560, 0x7a2e24], L: 4.625, W: 1.87, H: 2.04, wb: 2.82, wr: 0.378, tr: 1.53, tw: 0.24,
    phys: { mass: 1780, P: 84, vmax: 126, drive: 'awd', cg: 0.76, cgf: 0.52, mu: 0.88, freq: 1.7, zeta: 0.4, arb: 0.5, lock: 34, brake: 0.95, surf: { snow: 1.2, grass: 1.25, sand: 1.3, water: 1.2, bruk: 1.02 } }, snd: 'diesel', trait: { pl: 'Napęd 4x4, śnieg i piach mu niestraszne', en: '4x4, unstoppable off-road' },
    px: { f: 228, r: 1292, g: 787.4 }, wheels: [407.7, 1056.1],
    rim: 'steel5', rimR: 0.58, disc: 0x4c5036, slits: 5, tread: 1,
  },
];
export const RIMS = wheelStyle;
/** idle and red line of the game's drivetrain for every class of engine; the sound has the real ones (src/engine-sim/vehicles.js) */
export const revRange = (snd) => ({ idle: snd === 'diesel' ? 720 : 850, redline: { dwusuw: 5200, r2: 5600, r4: 6200 }[snd] || 4600 });
export const carById = (id) => CARS.find((c) => c.id === id) || CARS[0];

// side view -> metres (z forward, y up)
export function frame(s) {
  const p = s.px, L = p.L || s.L, k = L / Math.abs(p.r - p.f), off = p.off || 0;
  return { Z: (x) => L / 2 - ((x - p.f) / (p.r - p.f)) * L + off, Y: (y) => (p.g - y) * k, k };
}
// axle positions measured from the middle of the car
export function axles(s) { const f = frame(s), a = f.Z(s.wheels[0]), b = f.Z(s.wheels[1]), m = (a + b) / 2; return [m + s.wb / 2, m - s.wb / 2]; }
