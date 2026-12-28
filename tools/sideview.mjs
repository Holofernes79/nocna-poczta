import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1400, height: 800, deviceScaleFactor: 1 });
await page.bringToFront();
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 140; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 700));
const out = await page.evaluate(() => {
  const g = window.__GAME;
  for (const id of ['loading', 'ui', 'title']) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }
  g.state = 'playing'; g.freeze = false;
  g.debugTeleport(0.965, 0, 0);
  const c = g.car;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const right = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) };
  g.input.throttle = 0; g.input.steer = -1;
  for (let i = 0; i < 24; i++) g.simulate(1 / 60);
  g.freeze = true;
  g.camera.position.set(c.pos.x + right.x * 5.0 + fwd.x * 0.6, c.pos.y + 1.05, c.pos.z + right.z * 5.0 + fwd.z * 0.6);
  g.camera.lookAt(c.pos.x, c.pos.y + 0.68, c.pos.z);
  g.camera.fov = 38; g.camera.updateProjectionMatrix(); g.post.render(g.time);
  return { steer: +c.steer.toFixed(2), front: c.wheels.filter((w) => w.front).map((w) => +w.pivot.rotation.y.toFixed(2)), rear: c.wheels.filter((w) => !w.front).map((w) => +w.pivot.rotation.y.toFixed(3)) };
});
await page.screenshot({ path: '/tmp/car_side.png' });
await page.evaluate(() => {
  const g = window.__GAME; const c = g.car;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  g.camera.position.set(c.pos.x + fwd.x * 5.4, c.pos.y + 1.35, c.pos.z + fwd.z * 5.4);
  g.camera.lookAt(c.pos.x, c.pos.y + 0.66, c.pos.z);
  g.camera.fov = 36; g.camera.updateProjectionMatrix(); g.post.render(g.time);
});
await page.screenshot({ path: '/tmp/car_face.png' });
console.log(JSON.stringify(out));
await browser.disconnect();
