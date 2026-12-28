import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.goto('file:///Users/tomek-mac/Developer/nocna-poczta/eksport/Nocna-Poczta.html', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 60; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 2500));
const s = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').style.display = 'none';
  g.state = 'playing'; g.freeze = false;
  g.debugTeleport(0.30, 0, 0);
  const c = g.car;
  c.yaw += Math.PI / 2;
  c.group.rotation.y = c.yaw;
  g.input.throttle = 1; g.input.steer = 0.22;
  for (let i = 0; i < 220; i++) g.simulate(1 / 60);
  g.input.throttle = 0; g.input.steer = 0;
  for (let i = 0; i < 30; i++) g.simulate(1 / 60);
  g.freeze = true;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  g.camera.position.set(c.pos.x - fwd.x * 10, c.pos.y + 4.0, c.pos.z - fwd.z * 10);
  g.camera.lookAt(c.pos.x, c.pos.y + 0.1, c.pos.z);
  g.camera.fov = 56; g.camera.updateProjectionMatrix();
  g.post.render(g.time);
  return { ready: g.ready, car: g.car.modelLoaded, marks: g.skids.cursor, mat: g.skids.mesh.material.type, offroad: +c.offroad.toFixed(2) };
});
await page.screenshot({ path: '/tmp/single_skid.png' });
console.log(JSON.stringify({ s, errors: errors.slice(0, 4) }));
await browser.disconnect();
