import puppeteer from 'puppeteer-core';

// Screenshots of the GLB car inside the running game (vite on 5173, chrome CDP on 9222).
// usage: node tools/gltfview.mjs [outPrefix]
const prefix = process.argv[2] || '/tmp/gltf';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
let page = pages.find((p) => p.url().includes('127.0.0.1:5173'));
if (!page) page = await browser.newPage();
await page.setViewport({ width: 1400, height: 900, deviceScaleFactor: 1 });
const logs = [];
page.removeAllListeners('console');
page.removeAllListeners('pageerror');
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + (e.stack || e.message)));
await page.goto('http://127.0.0.1:5173/?dpr=1&quality=high', { waitUntil: 'domcontentloaded', timeout: 120000 });
let ok = false;
for (let i = 0; i < 180; i++) {
  ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready && window.__GAME.car && window.__GAME.car.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 500));
}
console.log('game+car ready:', ok);
const info = await page.evaluate(() => {
  const g = window.__GAME; const c = g.car;
  for (const id of ['loading', 'ui', 'title']) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }
  g.state = 'playing';
  g.debugTeleport(0.965, 0, 0);
  g.freeze = true;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const right = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) };
  window.__AT = (dx, dy, dz, tx, ty, tz, fov) => {
    g.camera.position.set(c.pos.x + fwd.x * dx + right.x * dz, c.pos.y + dy, c.pos.z + fwd.z * dx + right.z * dz);
    g.camera.lookAt(c.pos.x + fwd.x * tx, c.pos.y + ty, c.pos.z + fwd.z * tz);
    g.camera.fov = fov; g.camera.updateProjectionMatrix();
    g.post.render(g.time);
  };
  window.__AT(4.6, 1.45, 3.6, 0, 0.75, 0, 40);
  return {
    wheels: c.wheels.length, parcels: c.parcels.length,
    lamps: c.headlightMeshes.length, sprites: (c.tailGlowSprites || []).length,
    tailMat: !!c.tailMat, errors: (window.__ERRORS || []).slice(-4),
  };
});
console.log(JSON.stringify(info));
await new Promise((r) => setTimeout(r, 250));
await page.screenshot({ path: prefix + '_front34.png' });
await page.evaluate(() => window.__AT(-5.0, 1.6, 3.4, 0, 0.75, 0, 40));
await new Promise((r) => setTimeout(r, 250));
await page.screenshot({ path: prefix + '_rear34.png' });
await page.evaluate(() => window.__AT(-0.2, 1.15, 6.2, 0, 0.8, 0, 34));
await new Promise((r) => setTimeout(r, 250));
await page.screenshot({ path: prefix + '_side.png' });
await page.evaluate(() => window.__AT(3.4, 1.0, 0.9, 0, 0.7, 0, 38));
await new Promise((r) => setTimeout(r, 250));
await page.screenshot({ path: prefix + '_front.png' });

// driving + steering + braking
const drive = await page.evaluate(() => {
  const g = window.__GAME; const c = g.car;
  g.debugTeleport(0.965, 0, 0);
  g.freeze = false;
  g.input.throttle = 1; g.input.steer = 0;
  for (let i = 0; i < 150; i++) g.simulate(1 / 60);
  g.input.steer = 1;
  for (let i = 0; i < 30; i++) g.simulate(1 / 60);
  const out = { speed: +c.forwardVel.toFixed(2), steer: +c.steer.toFixed(3), wheelYaw: +(c.wheels[0]?.pivot.rotation.y ?? 0).toFixed(3), spin: +(c.wheels[0]?.spin.rotation.z ?? 0).toFixed(2) };
  g.freeze = true;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const right = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) };
  const cam = (dx, dy, dz, tx, ty, tz, fov) => {
    g.camera.position.set(c.pos.x + fwd.x * dx + right.x * dz, c.pos.y + dy, c.pos.z + fwd.z * dx + right.z * dz);
    g.camera.lookAt(c.pos.x + fwd.x * tx, c.pos.y + ty, c.pos.z + fwd.z * tz);
    g.camera.fov = fov; g.camera.updateProjectionMatrix();
    g.post.render(g.time);
  };
  window.__CAM = cam;
  cam(3.6, 0.75, 2.2, 1.4, 0.5, 0, 32);   // close on the steered front wheel
  return out;
});
await new Promise((r) => setTimeout(r, 250));
await page.screenshot({ path: prefix + '_steer.png' });
const drive2 = await page.evaluate(() => {
  const g = window.__GAME; const c = g.car;
  g.freeze = false;
  g.input.throttle = -1; g.input.steer = 0;
  for (let i = 0; i < 25; i++) g.simulate(1 / 60);
  g.freeze = true;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const right = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) };
  g.camera.position.set(c.pos.x + fwd.x * -6.8 + right.x * 0.0, c.pos.y + 2.45, c.pos.z + fwd.z * -6.8);
  g.camera.lookAt(c.pos.x + fwd.x * 4.8, c.pos.y + 1.05, c.pos.z + fwd.z * 4.8);
  g.camera.fov = 55; g.camera.updateProjectionMatrix();
  g.post.render(g.time);
  return { brake: +c.brakeAmount.toFixed(2), speed: +c.forwardVel.toFixed(2), tailEmissive: c.tailMat ? +c.tailMat.emissiveIntensity.toFixed(2) : null };
});
await new Promise((r) => setTimeout(r, 250));
await page.screenshot({ path: prefix + '_chase.png' });
console.log(JSON.stringify(drive), JSON.stringify(drive2));
console.log('LOGS', JSON.stringify(logs.slice(-8)));
await browser.disconnect();
