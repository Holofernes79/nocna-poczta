import puppeteer from 'puppeteer-core';

const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
await page.bringToFront();
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 120; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}

const measure = async (steer, secs, first) => page.evaluate(({ steer, secs, first }) => {
  const g = window.__GAME;
  document.getElementById('ui').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  g.freeze = false; g.state = 'playing';
  if (first) g.debugTeleport(0.2, 0, 0);
  const c = g.car;
  const y0 = c.yaw;
  g.input.throttle = 1; g.input.steer = steer;
  for (let i = 0; i < secs * 60; i++) g.simulate(1 / 60);
  let d = (c.yaw - y0) * 180 / Math.PI;
  while (d > 180) d -= 360; while (d < -180) d += 360;
  return {
    steer, secs,
    yaw0: +y0.toFixed(3), yaw1: +c.yaw.toFixed(3), deltaDeg: +d.toFixed(2),
    speed: +c.forwardVel.toFixed(2), lateral: +c.lateralVel.toFixed(2),
    x: +c.pos.x.toFixed(2), z: +c.pos.z.toFixed(2),
    frontYaw: c.wheels.filter((w) => w.front).map((w) => +w.pivot.rotation.y.toFixed(3)),
    rearYaw: c.wheels.filter((w) => !w.front).map((w) => +w.pivot.rotation.y.toFixed(4)),
  };
}, { steer, secs, first });

const straight = await measure(0, 1.2, true);
const right = await measure(-1, 0.9, false);
await page.evaluate(() => { const g = window.__GAME; g.input.throttle = 0; g.input.steer = 0; for (let i = 0; i < 30; i++) g.simulate(1 / 60); g.debugRender(); });
await page.screenshot({ path: '/tmp/steer.png' });
console.log(JSON.stringify({ straight, right }, null, 1));
await browser.disconnect();
