import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
await page.bringToFront();
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 100; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 900));
const out = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = true;
  g.debugTeleport(0.945, 0, 0);
  g.input.throttle = 1; g.input.steer = 0; g.input.handbrake = false;
  const rows = [];
  for (let i = 0; i < 150; i++) {
    g.simulate(1 / 60);
    rows.push({
      i,
      y: g.car.pos.y,
      chassisY: g.car.chassis.position.y,
      pitch: g.car.pitch,
      bodyPitch: g.car.bodyPitch,
      speed: g.car.forwardVel,
      nearY: (() => { const n = g.world.road.nearest(g.car.pos.x, g.car.pos.z, 20); return n ? n.y : null; })(),
    });
  }
  // differences
  const dy = [];
  for (let i = 1; i < rows.length; i++) dy.push({ i, d: rows[i].y - rows[i - 1].y, s: rows[i].speed, nearY: rows[i].nearY });
  const sorted = dy.slice().sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const car = g.car;
  const boxes = [];
  car.model.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    const inv = car.chassis.matrixWorld.clone().invert();
    b.applyMatrix4(inv);
    boxes.push({ name: o.name, mat: o.material && o.material.name, min: [b.min.x.toFixed(2), b.min.y.toFixed(2), b.min.z.toFixed(2)], max: [b.max.x.toFixed(2), b.max.y.toFixed(2), b.max.z.toFixed(2)] });
  });
  return { topDy: sorted.slice(0, 10), first: rows.slice(0, 5), boxes: boxes.filter((b) => b.name.includes('body') || b.name.includes('hood') || b.name.includes('green') || b.name.includes('glaz')) };
});
console.log(JSON.stringify(out));
await browser.disconnect();
