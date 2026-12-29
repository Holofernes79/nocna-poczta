// Regulator wydajności "Nocnej Poczty".
// Dobiera rozdzielczość renderowania, liczbę świateł punktowych, rozmiar mapy cieni
// i efekty (bloom/SMAA) do faktycznego FPS — zamiast zgadywać, czy sprzęt to udźwignie.
// Firefox na tym samym GPU wypada wyraźnie słabiej niż Chrome (droższe draw calle
// i wolniejszy fillrate), dlatego startujemy niżej i pozwalamy regulatorowi podnosić.

export const PERF_LEVELS = [
  // dpr to GÓRNA granica rozdzielczości; poniżej 1 renderujemy taniej niż natywnie.
  { name: 'max', dpr: 1.5, lights: 9, shadow: 2048, bloom: true, smaa: true },
  { name: 'high', dpr: 1.25, lights: 9, shadow: 2048, bloom: true, smaa: false },
  { name: 'mid', dpr: 1.0, lights: 9, shadow: 2048, bloom: true, smaa: false },
  { name: 'low', dpr: 0.85, lights: 6, shadow: 1024, bloom: true, smaa: false },
  { name: 'min', dpr: 0.72, lights: 4, shadow: 1024, bloom: false, smaa: false },
];

export class PerfGovernor {
  /**
   * @param {object} o
   * @param {number} o.level      poziom startowy
   * @param {number} o.min        najniższy dozwolony poziom (indeks)
   * @param {number} o.max        najwyższy dozwolony poziom (indeks)
   * @param {number} o.lowFps     poniżej tego progu obniżamy
   * @param {number} o.highFps    powyżej tego progu podnosimy (po `stable` oknach)
   * @param {number} o.window     ile klatek liczy jedno okno pomiaru
   * @param {number} o.stable     ile kolejnych szybkich okien pozwala podnieść poziom
   */
  constructor({ level = 0, min = 0, max = PERF_LEVELS.length - 1, lowFps = 45, highFps = 57, window = 90, stable = 3 } = {}) {
    this.level = level;
    this.min = min;
    this.max = max;
    this.lowFps = lowFps;
    this.highFps = highFps;
    this.window = window;
    this.stable = stable;
    this.auto = true;
    this.frames = 0;
    this.acc = 0;
    this.fps = 0;
    this.fastRuns = 0;
    this.downgrades = 0;
    this.upgrades = 0;
  }

  /** Karmi regulator czasem klatki (s). Zwraca { changed, level }. */
  sample(dt) {
    if (!this.auto || !(dt > 0) || dt > 0.5) return { changed: false, level: this.level };
    this.frames++;
    this.acc += dt;
    if (this.frames < this.window) return { changed: false, level: this.level };

    this.fps = this.frames / this.acc;
    this.frames = 0;
    this.acc = 0;

    if (this.fps < this.lowFps && this.level < this.max) {
      this.level++;
      this.downgrades++;
      this.fastRuns = 0;
      return { changed: true, level: this.level };
    }
    if (this.fps > this.highFps && this.level > this.min) {
      this.fastRuns++;
      if (this.fastRuns >= this.stable) {
        this.fastRuns = 0;
        this.level--;
        this.upgrades++;
        return { changed: true, level: this.level };
      }
      return { changed: false, level: this.level };
    }
    this.fastRuns = 0;
    return { changed: false, level: this.level };
  }

  /** Dolna granica poziomu (np. gdy gracz wybrał ręcznie "Ostra"). */
  setMin(level) {
    this.min = Math.max(0, Math.min(this.max, level | 0));
    if (this.level < this.min) this.level = this.min;
    return this.min;
  }

  /** Ręczny wybór jakości w pauzie: blokuje automat na tym poziomie. */
  pin(level) {
    this.auto = false;
    this.level = Math.max(this.min, Math.min(this.max, level));
    this.frames = 0;
    this.acc = 0;
    this.fastRuns = 0;
    return this.level;
  }
}
