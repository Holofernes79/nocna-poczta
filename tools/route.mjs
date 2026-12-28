import puppeteer from 'puppeteer-core';

const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.bringToFront();
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 140; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 700));

const info = await page.evaluate(() => {
  const g = window.__GAME;
  for (const id of ['loading', 'ui', 'title']) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }
  g.state = 'playing'; g.freeze = false;
  const r = g.world.road;
  const n = r.N;
  let mn = 1e9, mx = -1e9, maxGrade = 0, maxGradeAt = 0;
  for (let i = 0; i < n; i++) {
    const a = r.samples[i], b = r.samples[(i + 1) % n];
    mn = Math.min(mn, a.p.y); mx = Math.max(mx, a.p.y);
    const ds = Math.hypot(b.p.x - a.p.x, b.p.z - a.p.z);
    const gr = Math.abs(b.p.y - a.p.y) / Math.max(0.01, ds);
    if (gr > maxGrade) { maxGrade = gr; maxGradeAt = i / n; }
  }
  let minPond = 1e9;
  for (const h of g.world.layout.houses) {
    const pr = Math.hypot((h.x - 0) / 104, (h.z + 10) / 84);
    minPond = Math.min(minPond, pr);
  }
  return { length: +r.length.toFixed(1), yMin: +mn.toFixed(1), yMax: +mx.toFixed(1), maxGrade: +(maxGrade * 100).toFixed(1), maxGradeAt: +maxGradeAt.toFixed(2), houses: g.world.layout.houses.length, minHousePondPR: +minPond.toFixed(2) };
});

// gameplay: drive over the first crest, then brake
const brake = await page.evaluate(() => {
  const g = window.__GAME;
  g.debugTeleport(0.965, 0, 0);
  const c = g.car;
  g.input.throttle = 1; g.input.steer = 0;
  for (let i = 0; i < 180; i++) g.simulate(1 / 60);
  g.input.throttle = -1;
  for (let i = 0; i < 30; i++) g.simulate(1 / 60);
  g.camera.position.set(c.pos.x - Math.sin(c.yaw) * 6.8, c.pos.y + 2.45, c.pos.z - Math.cos(c.yaw) * 6.8);
  g.camera.lookAt(c.pos.x + Math.sin(c.yaw) * 4.8, c.pos.y + 1.05, c.pos.z + Math.cos(c.yaw) * 4.8);
  g.camera.fov = 55; g.camera.updateProjectionMatrix();
  g.post.render(g.time);
  return { brake: +c.brakeAmount.toFixed(2), speed: +c.forwardVel.toFixed(2), y: +c.pos.y.toFixed(2), pitch: +(c.pitch * 180 / Math.PI).toFixed(1) };
});
await page.screenshot({ path: '/tmp/route_chase.png' });

await page.evaluate(() => {
  const g = window.__GAME;
  g.input.throttle = 0;
  g.debugSetFree(0, 210, 300, 0, 4, 0, 70);
  g.post.render(g.time);
});
await page.screenshot({ path: '/tmp/route_air.png' });

console.log(JSON.stringify({ info, brake }));
await browser.disconnect();
