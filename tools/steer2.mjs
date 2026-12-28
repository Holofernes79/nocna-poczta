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
await new Promise((r) => setTimeout(r, 900));
const out = await page.evaluate(() => {
  const g = window.__GAME;
  for (const id of ['loading', 'ui', 'title']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }
  g.state = 'playing'; g.freeze = false;
  g.debugTeleport(0.17, 0, 0);
  const c = g.car;
  const y0 = c.yaw;
  g.input.throttle = 1; g.input.steer = 0;
  for (let i = 0; i < 70; i++) g.simulate(1 / 60);
  g.input.steer = -1;
  for (let i = 0; i < 48; i++) g.simulate(1 / 60);
  g.input.steer = 0;
  for (let i = 0; i < 40; i++) g.simulate(1 / 60);
  g.input.throttle = 0;
  let d = (c.yaw - y0) * 180 / Math.PI;
  while (d > 180) d -= 360; while (d < -180) d += 360;
  g.camera.position.set(c.pos.x - Math.sin(c.yaw) * 6.8, c.pos.y + 2.45, c.pos.z - Math.cos(c.yaw) * 6.8);
  g.camera.lookAt(c.pos.x + Math.sin(c.yaw) * 4.8, c.pos.y + 1.05, c.pos.z + Math.cos(c.yaw) * 4.8);
  g.camera.fov = 55; g.camera.updateProjectionMatrix();
  g.post.render(g.time);
  return {
    yawDelta: +d.toFixed(1), speed: +c.forwardVel.toFixed(2),
    lateral: +c.lateralVel.toFixed(3),
    front: c.wheels.filter((w) => w.front).map((w) => +w.pivot.rotation.y.toFixed(3)),
    rear: c.wheels.filter((w) => !w.front).map((w) => +w.pivot.rotation.y.toFixed(4)),
  };
});
await page.screenshot({ path: '/tmp/steer_view.png' });
console.log(JSON.stringify(out));
await browser.disconnect();
