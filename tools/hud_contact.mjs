import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.bringToFront();
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 120; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 600));
const h = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').classList.add('hidden');
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = false;
  g.debugTeleport(0.945, 0, 0);
  g.input.throttle = 1; g.input.steer = 0;
  for (let i = 0; i < 60; i++) g.simulate(1 / 60);
  g.input.throttle = 0;
  for (let i = 0; i < 20; i++) g.simulate(1 / 60);
  g.freeze = true;
  const c = g.car;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  g.camera.position.set(c.pos.x - fwd.x * 8.2, c.pos.y + 2.9, c.pos.z - fwd.z * 8.2);
  g.camera.lookAt(c.pos.x + fwd.x * 5.0, c.pos.y + 1.2, c.pos.z + fwd.z * 5.0);
  g.camera.fov = 55; g.camera.updateProjectionMatrix();
  g.updateDeliveryHud();
  g.post.render(g.time);
  return { dest: document.querySelector('#destination .dest-name').textContent, destDist: document.querySelector('#destination .dest-dist').textContent, map: document.getElementById('minimap').className, errors: (window.__ERRORS || []).slice(-3) };
});
await new Promise((r) => setTimeout(r, 1000));
await page.screenshot({ path: '/tmp/hud_start.png' });

const ct = await page.evaluate(() => {
  const g = window.__GAME;
  g.freeze = true;
  g.debugTeleport(0.20, 0, 0);
  const c = g.car;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const right = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) };
  g.camera.position.set(c.pos.x + right.x * 5.2 + fwd.x * 0.2, c.pos.y + 0.65, c.pos.z + right.z * 5.2 + fwd.z * 0.2);
  g.camera.lookAt(c.pos.x, c.pos.y + 0.40, c.pos.z);
  g.camera.fov = 32; g.camera.updateProjectionMatrix();
  g.post.render(g.time);
  return { carY: +c.pos.y.toFixed(2), ground: +g.world.groundAt(c.pos.x, c.pos.z).toFixed(2), wheelY: c.wheels[0].pivot.position.y };
});
await page.screenshot({ path: '/tmp/contact2.png' });
console.log(JSON.stringify({ h, ct }));
await browser.disconnect();
