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
await new Promise((r) => setTimeout(r, 900));
const out = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing';
  g.freeze = true;
  g.cameraMode = 2;
  g.debugTeleport(0.945, 0, 0);
  g.input.throttle = -1; g.input.steer = 0;
  for (let i = 0; i < 100; i++) { g.simulate(1 / 60); g.updateCamera(1 / 60); }
  g.post.render(g.time);
  const car = g.car;
  const fwd = { x: Math.sin(car.yaw), z: Math.cos(car.yaw) };
  const ox = g.camera.position.x - car.pos.x, oz = g.camera.position.z - car.pos.z;
  const lx = g.camLook.x - g.camera.position.x, lz = g.camLook.z - g.camera.position.z;
  return { mode: g.cameraMode, camReverse: +g.camReverse.toFixed(2), speed: +car.forwardVel.toFixed(2), camOffsetForward: +(ox * fwd.x + oz * fwd.z).toFixed(2), lookForward: +(lx * fwd.x + lz * fwd.z).toFixed(2) };
});
await page.screenshot({ path: '/tmp/reverse_bonnet.png' });
console.log(JSON.stringify(out));
await browser.disconnect();
