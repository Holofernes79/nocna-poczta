// The sharpness governor against a modelled graphics card: node tools/governor_test.mjs
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../src/game/game.js', import.meta.url), 'utf8'), i = src.indexOf('  governor(dt) {'), j = src.indexOf('\n  }', i) + 4, G = new Function('$', 'document', `return { ${src.slice(i, j)} }`)(() => ({}), { hidden: false });
let bad = 0; const run = (name, cost, check) => { const g = Object.assign(Object.create(G), { perf: { auto: true, scale: 1, t: 0, n: 0, bad: 0, good: 0, fps: 60 }, settings: { v: {} }, touch: { on: false }, resize() { this.sizes++; }, sizes: 0 }), o = []; for (let t = 0; t < 300;) { const ms = Math.max(1000 / 60, cost(g.perf.scale, t)), dt = ms / 1000 * (1 + (Math.sin(t * 91) * 0.01)); t += dt; const k = g.perf.fps; g.governor(dt); if (g.perf.n === 0) o.push(g.perf.fps); } const end = o.slice(-120), r = { scale: +g.perf.scale.toFixed(2), min: Math.round(Math.min(...end)), slow: end.filter((f) => f < 56).length, sizes: g.sizes }, ok = check(r); if (!ok) bad++; console.log(ok ? 'ok  ' : 'ŹLE ', name, JSON.stringify(r)); };
run('zapas mocy: pełna ostrość', (s) => 5 + 7 * s * s, (r) => r.scale === 1 && !r.sizes);
run('trochę za ciężko (54 kl./s)', (s) => 4 + 14.5 * s * s, (r) => r.slow <= 4 && r.scale > 0.85);
run('gorący Mac (40 kl./s)', (s) => 5 + 20 * s * s, (r) => r.slow <= 4 && r.scale > 0.65);
run('przeglądarka trzyma 30 kl./s', () => 33.3, (r) => r.sizes < 40);
run('chwilowe przegrzanie mija', (s, t) => 4 + (t > 30 && t < 90 ? 17 : 10) * s * s, (r) => r.scale === 1 && r.slow === 0);
process.exit(bad ? 1 : 0);
