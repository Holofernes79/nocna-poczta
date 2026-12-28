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
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').classList.add('hidden');
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = false;
  const t = g.targets[0];
  const mb = t.mailbox;
  const dx = mb.x - t.x, dz = mb.z - t.z;
  const L = Math.hypot(dx, dz) || 1;
  const ux = dx / L, uz = dz / L;
  const cx = mb.x - ux * 4.3, cz = mb.z - uz * 4.3;
  const gy = g.world.groundAt(cx, cz);
  const yaw = Math.atan2(ux, uz);
  g.car.reset(cx, cz, yaw, gy);
  g.car.group.position.set(cx, gy, cz);
  g.car.group.rotation.y = yaw;
  g.car.group.updateMatrixWorld(true);
  g.input.throttle = 0; g.input.steer = 0;
  for (let i = 0; i < 24; i++) g.simulate(1 / 60);
  g.updateDeliveryHud();
  g.beacon.update(g.time);
  g.freeze = true;
  const px = uz, pz = -ux;
  g.camera.position.set(cx - ux * 6.5 + px * 3.4, gy + 2.2, cz - uz * 6.5 + pz * 3.4);
  g.camera.lookAt(mb.x, gy + 1.9, mb.z);
  g.camera.fov = 50; g.camera.updateProjectionMatrix();
  g.post.render(g.time);
  return { beacon: g.beacon.visible, dist: Math.hypot(mb.x - cx, mb.z - cz).toFixed(2), prompt: document.getElementById('deliver-prompt').className, map: document.getElementById('minimap').className, ui: document.getElementById('ui').className };
});
await page.screenshot({ path: '/tmp/beacon.png' });

const fx = await page.evaluate(() => {
  const g = window.__GAME;
  g.freeze = false;
  for (let i = 0; i < 42; i++) g.simulate(1 / 60);
  for (let i = 0; i < 20; i++) g.simulate(1 / 60);
  g.freeze = true;
  const c = g.car;
  const fx = g.deliveryFx;
  g.updateDeliveryHud();
  g.post.render(g.time);
  return { fx: !!fx, fxT: fx ? +fx.t.toFixed(2) : null, beacon: g.beacon.visible, next: g.nextTarget, delivered: g.delivered, prompt: document.getElementById('deliver-prompt').className };
});
await page.screenshot({ path: '/tmp/deliver_anim.png' });

const after = await page.evaluate(() => {
  const g = window.__GAME;
  g.freeze = false;
  for (let i = 0; i < 80; i++) g.simulate(1 / 60);
  g.freeze = true;
  g.updateDeliveryHud();
  g.post.render(g.time);
  const c = g.car;
  const t = g.targets[g.nextTarget];
  return { next: g.nextTarget, delivered: g.delivered, beacon: g.beacon.visible, target: t ? t.name : null, beaconPos: g.beacon.group.position.toArray().map((n) => +n.toFixed(0)) };
});
console.log(JSON.stringify({ info, fx, after }));
await browser.disconnect();
