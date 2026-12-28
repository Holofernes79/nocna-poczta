import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.bringToFront();
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 120; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 900));
const boot = async () => page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = true;
});
const carShot = async (x, z, yaw, path) => {
  const info = await page.evaluate(({ x, z, yaw }) => {
    const g = window.__GAME;
    const w = g.world;
    g.car.pos.set(x, 0, z);
    g.car.yaw = yaw; g.car.forwardVel = 0;
    g.simulate(1 / 60);
    g.updateCamera(1 / 60, true);
    g.post.render(g.time);
    const c = g.car;
    const wheels = c.wheels.map((wh) => {
      const p = new g.camera.position.constructor();
      wh.spin.getWorldPosition(p);
      return +(p.y - 0.30).toFixed(3);
    });
    const snow = w.snowSampler(x, z);
    const rn = w.road.nearest(x, z, 10);
    const visible = Math.max(snow, (() => { const pr = w.base.pondPR(x, z); return pr < 1.045 ? -0.03 - (1 - Math.min(1, pr / 1.045)) * 0.06 : -99; })(), rn && rn.dist < 5.1 ? rn.y + 0.035 : -99);
    return { x: +c.pos.x.toFixed(1), y: +c.pos.y.toFixed(3), z: +c.pos.z.toFixed(1), visible: +visible.toFixed(3), gap: +(c.pos.y - visible).toFixed(3), wheels, roadDist: rn ? +rn.dist.toFixed(2) : null };
  }, { x, z, yaw });
  await page.screenshot({ path });
  return info;
};
await boot();
const pond = await carShot(-34, -38, Math.PI, '/tmp/final_pond.png');
const center = await carShot(-70, 5, Math.PI * 0.7, '/tmp/final_center_snow.png');
const bank = await page.evaluate(() => {
  const g = window.__GAME;
  g.debugTeleport(0.5, 4.2, 0);
  g.simulate(1 / 60);
  g.updateCamera(1 / 60, true);
  g.post.render(g.time);
  const c = g.car; const w = g.world; const rn = w.road.nearest(c.pos.x, c.pos.z, 10);
  return { x: +c.pos.x.toFixed(1), y: +c.pos.y.toFixed(3), z: +c.pos.z.toFixed(1), roadDist: rn ? +rn.dist.toFixed(2) : null, snow: +w.snowSampler(c.pos.x, c.pos.z).toFixed(3) };
});
await page.screenshot({ path: '/tmp/final_bank.png' });
await page.evaluate(() => {
  const g = window.__GAME;
  g.debugSetFree(-30.6, 1.2, -40.3, -34, 2.6, -44, 40);
  g.post.render(g.time);
});
await page.screenshot({ path: '/tmp/final_hut.png' });
console.log(JSON.stringify({ pond, center, bank }));
await browser.disconnect();
