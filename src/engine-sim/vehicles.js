// Engines of all the vehicles, in the format of vehicles.js from prl-rally-engine-sim. Every value left out is taken from ENGINE_DEFAULTS (engineSynth.js).
//   firing frequency = rpm / 60 * firesPerRev;   4-stroke: cylinders / 2,   2-stroke: cylinders
//   camDivider: ticks of the valve gear = rpm / camDivider (120 = one per turn of the camshaft, 30 = four; 0 = a two-stroke has no valves)
//   layers: the sliders of the original program, 1 = 100 %
// The Fiat 126p was tuned by Tomek by ear (sliders from his screenshot, 1 January 2027) against a recording. The others were fitted to octave levels of
// recordings of real engines (see tools/engine_test.mjs); they wait for his ear. In the game: T, then K opens the tuning panel.

const r4 = { cylinders: 4, strokes: 4, firesPerRev: 2, camDivider: 30, amps: [1, 0.92, 0.97, 1.05], fan: false, jitter: 0.32 };
const s21 = { ...r4, idle: 650, redline: 4200, valveFreq: [1500, 2900], amps: [1, 0.88, 0.94, 1.05] };

const VEHICLES = {
  fiat126p: {
    name: 'Polski Fiat 126p', engine: '650 · R2 · 4-suw · OHV · 652 cm³ · chłodzony powietrzem · gaźnik',
    cylinders: 2, strokes: 4, firesPerRev: 1, camDivider: 120, idle: 850, redline: 5500, // both pistons move together, a bang every 360°
    bodyBase: 135, bodyRange: 45,
    resonances: [[160, 1.8, 5], [430, 1.5, 2], [520, 1.5, 2.5], [680, 2, 4], [940, 1.4, 2], [1300, 1.2, 1.5]],
    metalFreqs: [680, 780, 1150, 1370, 1720, 1980, 2450, 2700, 3150, 3600], metalAmps: [1, 0.55, 0.6, 0.4, 0.45, 0.3, 0.32, 0.22, 0.24, 0.16], metalTaus: [0.028, 0.024, 0.017, 0.015, 0.013, 0.012, 0.01, 0.009, 0.008, 0.007],
    fan: true, valveFreq: [1800, 3800], alternate: { ampB: 0.82, freqB: 1.045 },
    layers: { exhaust: 0.52, metal: 0.28, fan: 0.27, valves: 0.4, rough: 0.35 },
  },
  fiat125p: {
    ...r4, name: 'Polski Fiat 125p', engine: '1.5 · R4 · 4-suw · OHV · 1481 cm³ · gaźnik', idle: 850, redline: 5800,
    bodyBase: 150, bodyRange: 80, pulse: 0.034, crack: 0.5, lowpass: [1100, 1900, 700],
    resonances: [[125, 1.6, 3], [265, 1.8, 4], [560, 1.6, 2], [980, 1.4, 3], [1700, 1.2, 3]],
    metalFreqs: [620, 910, 1330, 1840, 2450, 3260], metalAmps: [0.8, 0.6, 0.55, 0.45, 0.35, 0.25], metalTaus: [0.014, 0.012, 0.01, 0.008, 0.007, 0.006],
    layers: { exhaust: 0.6, metal: 0.4, fan: 0, valves: 0.5, rough: 0.35 },
    gain: 0.64,
  },
  polonez: {
    ...r4, name: 'FSO Polonez', engine: '1.5 / 1.6 · R4 · 4-suw · OHV · 1598 cm³ · gaźnik', idle: 850, redline: 5600,
    bodyBase: 118, bodyRange: 62, pulse: 0.042, crack: 0.36, lowpass: [750, 1250, 450],
    resonances: [[95, 1.6, 5], [205, 1.8, 4.5], [430, 1.6, 2], [820, 1.4, 1], [1400, 1.2, 1]],
    metalFreqs: [540, 820, 1210, 1690, 2280], metalAmps: [0.9, 0.55, 0.4, 0.28, 0.18], metalTaus: [0.015, 0.012, 0.01, 0.008, 0.006],
    layers: { exhaust: 0.6, metal: 0.26, fan: 0, valves: 0.42, rough: 0.33 },
    gain: 0.8,
  },
  zuk: {
    ...s21, name: 'FSC Żuk', engine: 'S-21 · R4 · 4-suw · OHV · 2120 cm³ · gaźnik',
    bodyBase: 78, bodyRange: 48, pulse: 0.06, crack: 0.42, lowpass: [700, 1100, 450],
    resonances: [[72, 1.5, 5], [150, 1.7, 4], [330, 1.3, 5], [640, 1.3, 4], [1100, 1.2, 1]],
    metalFreqs: [410, 640, 980, 1420, 1950, 2600], metalAmps: [1, 0.7, 0.5, 0.35, 0.25, 0.15], metalTaus: [0.024, 0.019, 0.015, 0.011, 0.009, 0.007],
    layers: { exhaust: 0.62, metal: 0.4, fan: 0, valves: 0.62, rough: 0.5 },
    gain: 0.87,
  },
  nysa: {
    ...s21, name: 'ZSD Nysa 522', engine: 'S-21 · R4 · 4-suw · OHV · 2120 cm³ · gaźnik',
    bodyBase: 74, bodyRange: 42, pulse: 0.06, crack: 0.28, lowpass: [520, 720, 280],
    resonances: [[70, 1.5, 5.5], [140, 1.7, 4], [300, 1.3, 3.5], [600, 1.5, 0.5]],
    metalFreqs: [380, 590, 900, 1300, 1800], metalAmps: [1, 0.6, 0.38, 0.22, 0.14], metalTaus: [0.02, 0.016, 0.012, 0.009, 0.007],
    layers: { exhaust: 0.62, metal: 0.2, fan: 0, valves: 0.5, rough: 0.45 },
    gain: 0.8,
  },
  // not on Tomek's list: the same S-21 under the bonnet, a shorter and freer exhaust than in the Żuk
  tarpan: {
    ...s21, name: 'Tarpan 233', engine: 'S-21 · R4 · 4-suw · OHV · 2120 cm³ · gaźnik',
    bodyBase: 84, bodyRange: 52, pulse: 0.055, crack: 0.46, lowpass: [800, 1300, 500],
    resonances: [[80, 1.5, 4.5], [170, 1.7, 4], [370, 1.3, 5], [720, 1.3, 4.5], [1250, 1.2, 1.5]],
    metalFreqs: [450, 700, 1060, 1530, 2100, 2800], metalAmps: [1, 0.7, 0.5, 0.38, 0.26, 0.16], metalTaus: [0.022, 0.018, 0.014, 0.011, 0.009, 0.007],
    layers: { exhaust: 0.62, metal: 0.42, fan: 0, valves: 0.62, rough: 0.5 },
    gain: 0.87,
  },
  // not on Tomek's list: the older M-20, side valves (far quieter valve gear), slow and soft
  warszawa: {
    ...s21, name: 'FSO Warszawa M20', engine: 'M-20 · R4 · 4-suw · dolnozaworowy · 2120 cm³ · gaźnik', idle: 600, redline: 3800, valveFreq: [1100, 2100],
    bodyBase: 70, bodyRange: 42, pulse: 0.065, crack: 0.3, lowpass: [560, 850, 320],
    resonances: [[66, 1.5, 5.5], [135, 1.7, 4], [290, 1.3, 4], [560, 1.5, 1]],
    metalFreqs: [390, 600, 930, 1350, 1850], metalAmps: [1, 0.65, 0.42, 0.26, 0.16], metalTaus: [0.022, 0.017, 0.013, 0.01, 0.008],
    layers: { exhaust: 0.62, metal: 0.26, fan: 0, valves: 0.26, rough: 0.42 },
    gain: 0.95,
  },
  syrena: {
    name: 'FSO Syrena 105 / Bosto', engine: 'S-31 · R3 · 2-suw · 842 cm³ · chłodzony cieczą · gaźnik',
    cylinders: 3, strokes: 2, firesPerRev: 3, camDivider: 0, idle: 900, redline: 4800, amps: [1, 0.82, 0.92], miss: 0.3, overrun: 0.5, fan: false,
    bodyBase: 215, bodyRange: 110, pulse: 0.022, crack: 0.8, lowpass: [1700, 2300, 900],
    resonances: [[135, 1.4, 6], [240, 2, 4], [520, 2.4, 5], [1080, 1.8, 5], [1900, 1.5, 3]],
    metalFreqs: [760, 1120, 1490, 1980, 2560, 3300, 4200], metalAmps: [1, 0.85, 0.7, 0.6, 0.45, 0.35, 0.22], metalTaus: [0.022, 0.018, 0.016, 0.013, 0.011, 0.009, 0.007],
    layers: { exhaust: 0.55, metal: 0.95, fan: 0, valves: 0, rough: 0.6 },
  },
  honker: {
    ...r4, name: 'Tarpan Honker 4x4', engine: 'Andoria 4C90 · R4 · 4-suw · Diesel · 2417 cm³', idle: 750, redline: 4100, valveFreq: [1500, 2900], amps: [1, 0.94, 0.98, 1.03], pops: 0, overrun: 0.55,
    bodyBase: 72, bodyRange: 45, pulse: 0.055, crack: 0.34, lowpass: [620, 900, 350],
    resonances: [[65, 1.5, 5], [132, 1.7, 3.5], [300, 1.3, 3], [520, 1.6, 2], [900, 1.4, 1]],
    metalFreqs: [420, 660, 1010, 1460, 2000], metalAmps: [1, 0.6, 0.45, 0.3, 0.2], metalTaus: [0.018, 0.015, 0.012, 0.009, 0.007],
    layers: { exhaust: 0.6, metal: 0.24, fan: 0, valves: 0.4, rough: 0.3, knock: 0.06 }, // knock: set by Tomek, more of it sounded like a fault
    gain: 0.68,
  },
  // not on Tomek's list: the tractor on the route
  ursus: {
    name: 'Ursus C-330', engine: 'S-312 · R2 · 4-suw · Diesel · 1960 cm³', cylinders: 2, strokes: 4, firesPerRev: 1, camDivider: 60, idle: 600, redline: 2300, valveFreq: [1200, 2300], alternate: { ampB: 0.9, freqB: 1.03 }, pops: 0, overrun: 0.6, fan: false,
    bodyBase: 62, bodyRange: 30, pulse: 0.085, crack: 0.5, lowpass: [700, 900, 350],
    resonances: [[62, 1.4, 5], [140, 1.6, 3.5], [380, 1.6, 2.5], [760, 1.5, 2]],
    metalFreqs: [360, 560, 870, 1290, 1800], metalAmps: [1, 0.7, 0.5, 0.35, 0.22], metalTaus: [0.022, 0.018, 0.014, 0.011, 0.008],
    layers: { exhaust: 0.7, metal: 0.4, fan: 0, valves: 0.5, rough: 0.5, knock: 0.7 },
    gain: 1.1,
  },
};
/** car of the game -> engine; the estate has the engine of the saloon */
const ENGINE_OF = { fiat125p: 'fiat125p', kombi: 'fiat125p', maluch: 'fiat126p', polonez: 'polonez', syrena: 'syrena', bosto: 'syrena', warszawa: 'warszawa', nysa: 'nysa', zuk: 'zuk', tarpan: 'tarpan', honker: 'honker', ursus: 'ursus' };
export { VEHICLES, ENGINE_OF };
