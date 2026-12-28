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
const state = await page.evaluate(() => {
  const g = window.__GAME;
  for (const id of ['loading']) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }
  g.start();
  g.freeze = false;
  g.debugTeleport(0.945, 0, 0);
  g.input.throttle = 1; g.input.steer = 0;
  for (let i = 0; i < 70; i++) g.simulate(1 / 60);
  g.input.throttle = 0;
  g.freeze = true;
  g.updateDeliveryHud();
  const c = g.car;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  g.camera.position.set(c.pos.x - fwd.x * 8.5, c.pos.y + 3.1, c.pos.z - fwd.z * 8.5);
  g.camera.lookAt(c.pos.x + fwd.x * 7.0, c.pos.y + 1.5, c.pos.z + fwd.z * 7.0);
  g.camera.fov = 55; g.camera.updateProjectionMatrix();
  g.beacon.update(g.time);
  g.post.render(g.time);
  const t = g.targets[0];
  const dx = t.mailbox.x - c.pos.x, dz = t.mailbox.z - c.pos.z;
  return {
    target: t.name, targetMailbox: [t.mailbox.x, t.mailbox.z], dist: Math.hypot(dx, dz).toFixed(1),
    beaconVisible: g.beacon.visible, beaconPos: g.beacon.group.position.toArray().map((n) => +n.toFixed(1)),
    minimap: !!document.getElementById('minimap-canvas').width, mapShow: document.getElementById('minimap').className,
    errors: (window.__ERRORS || []).slice(-5),
  };
});
await page.screenshot({ path: '/tmp/ui_start.png' });
console.log(JSON.stringify(state));
await browser.disconnect();
