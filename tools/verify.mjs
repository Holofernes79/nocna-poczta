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

// 1. clean beacon shot, free camera on the lane side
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
  const cx = mb.x + ux * 12, cz = mb.z + uz * 12;
  const gy = g.world.groundAt(mb.x, mb.z);
  g.debugSetFree(cx, gy + 4.2, cz, mb.x, gy + 1.8, mb.z, 46);
  g.beacon.update(1.15);
  g.updateDeliveryHud();
  g.post.render(g.time);
  return { mb: [mb.x.toFixed(1), mb.z.toFixed(1)], cam: [cx.toFixed(1), cz.toFixed(1)], beacon: g.beacon.visible, dist: L.toFixed(1) };
});
await page.screenshot({ path: '/tmp/beacon2.png' });

// 2. deliver animation, clean high camera
const d = await page.evaluate(() => {
  const g = window.__GAME;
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
  g.freeze = true;
  const near = g.world.road.nearest(mb.x, mb.z, 50);
  const p = near.sample.p;
  const dx2 = p.x - mb.x, dz2 = p.z - mb.z;
  const L2 = Math.hypot(dx2, dz2) || 1;
  const ux2 = dx2 / L2, uz2 = dz2 / L2;
  g.debugSetFree(mb.x + ux2 * 11, gy + 5.5, mb.z + uz2 * 11, mb.x, gy + 1.6, mb.z, 50);
  g.updateDeliveryHud();
  g.post.render(g.time);
  return { fx: !!g.deliveryFx, fxT: g.deliveryFx ? +g.deliveryFx.t.toFixed(2) : null, beacon: g.beacon.visible };
});
await page.screenshot({ path: '/tmp/deliver2.png' });

// 3. skid tracks from a chase camera
const s = await page.evaluate(() => {
  const g = window.__GAME;
  g.freeze = false;
  g.debugTeleport(0.30, 0, 0);
  const c = g.car;
  c.yaw += Math.PI / 2;
  c.group.rotation.y = c.yaw;
  g.input.throttle = 1; g.input.steer = 0.25;
  for (let i = 0; i < 200; i++) g.simulate(1 / 60);
  g.input.throttle = 0; g.input.steer = 0;
  for (let i = 0; i < 30; i++) g.simulate(1 / 60);
  g.freeze = true;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  g.camera.position.set(c.pos.x - fwd.x * 8.5, c.pos.y + 3.0, c.pos.z - fwd.z * 8.5);
  g.camera.lookAt(c.pos.x, c.pos.y + 0.2, c.pos.z);
  g.camera.fov = 55; g.camera.updateProjectionMatrix();
  g.post.render(g.time);
  return { marks: g.skids.cursor, offroad: +c.offroad.toFixed(2) };
});
await page.screenshot({ path: '/tmp/skid2.png' });

console.log(JSON.stringify({ b, d, s }));
await browser.disconnect();
