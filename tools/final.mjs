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
  g.debugTeleport(0.968, 0, 0);
  const c = g.car;
  g.input.throttle = 1; g.input.steer = 0;
  for (let i = 0; i < 110; i++) g.simulate(1 / 60);
  g.input.throttle = -1;
  for (let i = 0; i < 22; i++) g.simulate(1 / 60);
  g.freeze = true;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  g.camera.position.set(c.pos.x - fwd.x * 7.9, c.pos.y + 2.80, c.pos.z - fwd.z * 7.9);
  g.camera.lookAt(c.pos.x + fwd.x * 5.6, c.pos.y + 1.15, c.pos.z + fwd.z * 5.6);
  g.camera.fov = 55; g.camera.updateProjectionMatrix();
  g.world.pennants.update(g.time);
  g.post.render(g.time);
  return {
    brake: +c.brakeAmount.toFixed(2),
    pennants: g.world.pennants.group.children.length,
    errors: (window.__ERRORS || []).slice(-4),
  };
});
await page.screenshot({ path: '/tmp/final_start.png' });

await page.evaluate(() => {
  const g = window.__GAME; const c = g.car;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  g.input.throttle = 0;
  g.camera.position.set(c.pos.x + fwd.x * 9, c.pos.y + 3.2, c.pos.z + fwd.z * 9);
  g.camera.lookAt(c.pos.x + fwd.x * 22, c.pos.y + 5.0, c.pos.z + fwd.z * 22);
  g.camera.fov = 58; g.camera.updateProjectionMatrix();
  g.post.render(g.time);
});
await page.screenshot({ path: '/tmp/final_pennants.png' });

console.log(JSON.stringify(info));
await browser.disconnect();
