// Pictures for the README (docs/trasa-*.jpg, docs/title.jpg): a race on every route, seen as the player sees it.
// node tools/readme_shots.mjs [url] [map,map | title] [out dir] — needs npm run dev; SEC=8,16 tries other moments (files with the second in the name), CAR=syrena another car, LEVEL=0 slower rivals, PACE=1.2 a faster player
import puppeteer from 'puppeteer-core';
const url = process.argv[2] || 'http://127.0.0.1:5180/', only = process.argv[3]?.split(','), out = process.argv[4] || 'docs';
// route: [car, colour, seconds of racing before the picture]
const SHOTS = { tatry: ['polonez', 0, 24], bieszczady: ['zuk', 0, 22], mazury: ['warszawa', 0, 24], kazimierz: ['syrena', 0, 9], hel: ['maluch', 0, 7], jura: ['polonez', 1, 22], karpacz: ['honker', 0, 34], beskid: ['fiat125p', 1, 15], gdansk: ['bosto', 0, 22], title: ['fiat125p', 1, 0] };
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], protocolTimeout: 180000 });
for (const id of only || Object.keys(SHOTS)) {
  const [car, color, sec] = SHOTS[id], p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 }); p.on('pageerror', (e) => console.log(id, 'BŁĄD', e.message));
  await p.evaluateOnNewDocument((map, car, color, level) => { for (const [k, v] of Object.entries({ map, car, color, mode3: 'race', level })) localStorage.setItem('np2:' + k, v); }, id === 'title' ? 'beskid' : id, process.env.CAR || car, color, process.env.LEVEL || 1);
  await p.goto(url); await p.waitForFunction("window.game && game.state === 'menu' && !game.busy && game.car", { timeout: 120000, polling: 300 });
  await p.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
  await p.evaluate(async (menu, pace) => {
    const g = game, f = g.frame.bind(g); g.frame = () => {}; g.perf.auto = false; g.audio.start = () => {}; window.draw = () => f(1 / 60); if (menu) return;
    g.start(); await Promise.all(g.mode.rivals.map((r) => r.car.ready)); const R = g.mode.rivals[0], o = Object.assign(Object.create(Object.getPrototypeOf(R)), { world: g.world, phys: g.phys, i: 0, hint: -1, stuck: 0, pace, line: R.line, plan: R.plan, off: 0, s: 0 }); o.place = () => { o.stuck = 0; g.reset(); }; { const q = g.world.track.project(g.phys.p.x, g.phys.p.z); o.off = q.lat - R.line.lat[q.i]; } // off the line in his own row, not into the neighbour
    g.auto = (dt) => { if (g.locked) return; g.phys.analog = true; o.drive(dt, g.mode.runners.filter((r) => !r.me).map((r) => ({ s: r.s, lat: r.lat, v: r.phys.speed })), true); };
    window.sim = (to) => { const r = g.post.render; g.post.render = () => {}; while (g.mode.t < to) f(1 / 60); g.post.render = r; };
  }, id === 'title', +(process.env.PACE || 1));
  const secs = process.env.SEC && sec ? process.env.SEC.split(',').map(Number) : [sec];
  for (const s of secs) {
    const info = await p.evaluate((s) => { if (s) sim(s); document.querySelector('#keys').classList.remove('on'); draw(); return s ? `${s} s, ${game.mode.pos}. miejsce, ${Math.round(game.phys.speed * 3.6)} km/h` : 'menu'; }, s);
    await new Promise((r) => setTimeout(r, 1500)); await p.evaluate(() => draw()); // the big START fades in real time
    await p.screenshot({ path: `${out}/${id === 'title' ? 'title' : `trasa-${id}`}${secs.length > 1 ? `-${s}` : ''}.jpg`, type: 'jpeg', quality: 88 }); console.log(id, info);
  }
  await p.close();
}
await b.close();
