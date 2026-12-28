import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1500, height: 900, deviceScaleFactor: 1 });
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
  g.debugTeleport(0.20, 0, 0);
  const c = g.car;
  g.freeze = true;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const right = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) };
  g.camera.position.set(c.pos.x + right.x * 5.0 + fwd.x * 0.2, c.pos.y + 0.75, c.pos.z + right.z * 5.0 + fwd.z * 0.2);
  g.camera.lookAt(c.pos.x, c.pos.y + 0.45, c.pos.z);
  g.camera.fov = 34; g.camera.updateProjectionMatrix(); g.post.render(g.time);
  return { y: +c.pos.y.toFixed(2), wheelR: c.wheels[0].pivot.position.y, ground: +g.world.groundAt(c.pos.x, c.pos.z).toFixed(2) };
});
await page.screenshot({ path: '/tmp/contact.png' });

const skid = await page.evaluate(() => {
  const g = window.__GAME; const c = g.car;
  g.freeze = false;
  g.debugTeleport(0.30, 0, 0);
  c.yaw += Math.PI / 2;
  c.group.rotation.y = c.yaw;
  g.input.throttle = 1; g.input.steer = 0;
  for (let i = 0; i < 170; i++) g.simulate(1 / 60);
  g.input.throttle = 0;
  for (let i = 0; i < 20; i++) g.simulate(1 / 60);
  g.freeze = true;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  g.camera.position.set(c.pos.x - fwd.x * 9, c.pos.y + 5.5, c.pos.z - fwd.z * 9);
  g.camera.lookAt(c.pos.x, c.pos.y + 0.2, c.pos.z);
  g.camera.fov = 55; g.camera.updateProjectionMatrix(); g.post.render(g.time);
  return { offroad: +c.offroad.toFixed(2), speed: +c.forwardVel.toFixed(2), marks: g.skids.cursor };
});
await page.screenshot({ path: '/tmp/skid.png' });
console.log(JSON.stringify({ info, skid }));
await browser.disconnect();
