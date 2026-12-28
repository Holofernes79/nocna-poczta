import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.goto('file:///Users/tomek-mac/Developer/nocna-poczta/eksport/Nocna-Poczta.html', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 80; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 1500));
const out = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing';
  g.freeze = true;
  g.debugTeleport(0.945, 0, 0);
  g.input.throttle = -1; g.input.steer = 0;
  for (let i = 0; i < 100; i++) { g.simulate(1 / 60); g.updateCamera(1 / 60); }
  const car = g.car;
  const fwd = { x: Math.sin(car.yaw), z: Math.cos(car.yaw) };
  const ox = g.camera.position.x - car.pos.x, oz = g.camera.position.z - car.pos.z;
  const lx = g.camLook.x - g.camera.position.x, lz = g.camLook.z - g.camera.position.z;
  // synthetic handbrake check
  const flat = () => 0;
  car.reset(0, 0, 0, 0); car.offroad = 0; car.forwardVel = 10; car.throttleSm = 0; car.steerInputSmooth = 0;
  const r0 = car.rearSpin;
  for (let i = 0; i < 50; i++) car.update(1 / 60, { throttle: 0, steer: 1, handbrake: true }, flat, [], 1);
  return {
    ready: g.ready, state: g.state, camReverse: +g.camReverse.toFixed(2),
    camOffsetForward: +(ox * fwd.x + oz * fwd.z).toFixed(2),
    lookForward: +(lx * fwd.x + lz * fwd.z).toFixed(2),
    rearLocked: +(car.rearSpin - r0).toFixed(2),
    steer: +(car.steer * 180 / Math.PI).toFixed(1),
  };
});
console.log(JSON.stringify({ out, errors: errors.slice(0, 4) }));
await browser.disconnect();
