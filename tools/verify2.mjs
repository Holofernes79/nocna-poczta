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
await new Promise((r) => setTimeout(r, 800));

const b = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').classList.add('hidden');
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = false;
  const t = g.targets[0];
  const mb = t.mailbox;
  const near = g.world.road.nearest(mb.x, mb.z, 50);
  const p = near.sample.p;
  const dx = p.x - mb.x, dz = p.z - mb.z;
  const L = Math.hypot(dx, dz) || 1;
  const ux = dx / L, uz = dz / L;
  const gy = g.world.groundAt(mb.x, mb.z);
  g.debugSetFree(mb.x + ux * 12, gy + 4.0, mb.z + uz * 12, mb.x, gy + 1.8, mb.z, 46);
  g.beacon.update(1.15);
  g.updateDeliveryHud();
  g.post.render(g.time);
  return { beacon: g.beacon.visible, dist: L.toFixed(1) };
});
await new Promise((r) => setTimeout(r, 1100));
await page.screenshot({ path: '/tmp/beacon3.png' });

const sk = await page.evaluate(() => {
  const g = window.__GAME;
  g.freeze = false;
  g.debugTeleport(0.30, 0, 0);
  const c = g.car;
  c.yaw += Math.PI / 2;
  c.group.rotation.y = c.yaw;
  g.input.throttle = 1; g.input.steer = 0.2;
  for (let i = 0; i < 200; i++) g.simulate(1 / 60);
  g.input.throttle = 0; g.input.steer = 0;
  for (let i = 0; i < 40; i++) g.simulate(1 / 60);
  g.freeze = true;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  g.camera.position.set(c.pos.x - fwd.x * 9, c.pos.y + 3.2, c.pos.z - fwd.z * 9);
  g.camera.lookAt(c.pos.x, c.pos.y + 0.1, c.pos.z);
  g.camera.fov = 58; g.camera.updateProjectionMatrix();
  g.post.render(g.time);
  return { marks: g.skids.cursor, offroad: +c.offroad.toFixed(2) };
});
await page.screenshot({ path: '/tmp/skid3.png' });

await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('ui').style.display = 'none';
  g.freeze = true;
  const s = g.world.road.atT(0.982);
  const c = s.p, r = s.right;
  g.camera.position.set(c.x + r.x * 4.2 + s.t.x * 1.0, c.y + 3.2, c.z + r.z * 4.2 + s.t.z * 1.0);
  g.camera.lookAt(c.x + s.t.x * 1.0, c.y + 5.2, c.z + s.t.z * 1.0);
  g.camera.fov = 52; g.camera.updateProjectionMatrix();
  g.world.pennants.update(1.0);
  g.post.render(1.0);
});
await page.screenshot({ path: '/tmp/flags_a.png' });
await page.evaluate(() => {
  const g = window.__GAME;
  g.world.pennants.update(3.4);
  g.post.render(3.4);
});
await page.screenshot({ path: '/tmp/flags_b.png' });

const d = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('ui').style.display = 'block';
  g.freeze = false;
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
  for (let i = 0; i < 70; i++) g.simulate(1 / 60);
  for (let i = 0; i < 28; i++) g.simulate(1 / 60);
  g.freeze = true;
  const near = g.world.road.nearest(mb.x, mb.z, 50);
  const p = near.sample.p;
  const dx2 = p.x - mb.x, dz2 = p.z - mb.z;
  const L2 = Math.hypot(dx2, dz2) || 1;
  const ux2 = dx2 / L2, uz2 = dz2 / L2;
  g.debugSetFree(mb.x + ux2 * 10, gy + 4.6, mb.z + uz2 * 10, mb.x, gy + 1.5, mb.z, 50);
  g.updateDeliveryHud();
  g.post.render(g.time);
  return { fx: !!g.deliveryFx, fxT: g.deliveryFx ? +g.deliveryFx.t.toFixed(2) : null, beacon: g.beacon.visible };
});
await new Promise((r) => setTimeout(r, 1100));
await page.screenshot({ path: '/tmp/deliver3.png' });

console.log(JSON.stringify({ b, sk, d }));
await browser.disconnect();
