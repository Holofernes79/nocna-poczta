import puppeteer from 'puppeteer-core';

const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1400, height: 900, deviceScaleFactor: 1 });
await page.bringToFront();
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 140; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 700));
const errors = await page.evaluate(() => (window.__ERRORS || []).slice(-6));

const setup = await page.evaluate(() => {
  const g = window.__GAME;
  for (const id of ['loading', 'ui', 'title']) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }
  g.state = 'playing'; g.freeze = false;
  g.debugTeleport(0.965, 0, 0);
  const c = g.car;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const right = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) };
  const at = (dx, dy, dz, tx, ty, tz, fov) => {
    g.camera.position.set(c.pos.x + fwd.x * dx + right.x * dz, c.pos.y + dy, c.pos.z + fwd.z * dx + right.z * dz);
    g.camera.lookAt(c.pos.x + fwd.x * tx, c.pos.y + ty, c.pos.z + fwd.z * tz);
    g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.post.render(g.time);
  };
  window.__AT = at;
  at(4.4, 1.35, 3.6, 0, 0.7, 0, 42);
  return { y: +c.pos.y.toFixed(2), wheels: c.wheels.map((w) => w.front), errors: window.__ERRORS ? window.__ERRORS.length : 0 };
});
await page.screenshot({ path: '/tmp/car_front.png' });

await page.evaluate(() => { window.__AT(-4.6, 1.5, 3.4, 0, 0.7, 0, 42); });
await page.screenshot({ path: '/tmp/car_rear.png' });

// chase, braking
const drive = await page.evaluate(() => {
  const g = window.__GAME; const c = g.car;
  g.debugTeleport(0.965, 0, 0);
  g.input.throttle = 1; g.input.steer = 0;
  for (let i = 0; i < 150; i++) g.simulate(1 / 60);
  g.input.throttle = -1;
  for (let i = 0; i < 25; i++) g.simulate(1 / 60);
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  g.camera.position.set(c.pos.x - fwd.x * 6.8, c.pos.y + 2.45, c.pos.z - fwd.z * 6.8);
  g.camera.lookAt(c.pos.x + fwd.x * 4.8, c.pos.y + 1.05, c.pos.z + fwd.z * 4.8);
  g.camera.fov = 55; g.camera.updateProjectionMatrix(); g.post.render(g.time);
  return { brake: +c.brakeAmount.toFixed(2), speed: +c.forwardVel.toFixed(2) };
});
await page.screenshot({ path: '/tmp/car_chase.png' });
console.log(JSON.stringify({ setup, drive, errors }));
await browser.disconnect();
