import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.bringToFront();
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 100; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 900));
const data = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = true;
  g.car.pos.set(-34, 0, -38);
  g.car.yaw = Math.PI;
  g.car.forwardVel = 0;
  g.simulate(1 / 60);
  g.updateCamera(1 / 60, true);
  g.post.render(g.time);
  const car = g.car;
  const w = g.world;
  const ice = (x, z) => {
    const pr = w.base.pondPR(x, z);
    const rr = Math.min(1, pr / 1.045);
    return -0.03 - (1 - rr) * 0.06;
  };
  const hutY = ice(-34, -44);
  const wheels = car.wheels.map((wh) => {
    const p = new g.camera.position.constructor();
    wh.spin.getWorldPosition(p);
    return +((p.y - 0.30) - (car.pos.y)).toFixed(3);
  });
  return {
    car: { x: +car.pos.x.toFixed(1), y: +car.pos.y.toFixed(3), z: +car.pos.z.toFixed(1) },
    groundAt: +w.groundAt(car.pos.x, car.pos.z).toFixed(3),
    iceAtCar: +ice(car.pos.x, car.pos.z).toFixed(3),
    carAboveIce: +(car.pos.y - ice(car.pos.x, car.pos.z)).toFixed(3),
    wheelBottomVsCarY: wheels,
    hut: { y: +hutY.toFixed(3) },
    pierIce: +ice(0, -10).toFixed(3),
    props: (() => {
      const out = [];
      w.propsPak.group.traverse((o) => {
        if (o.isGroup && o !== w.propsPak.group) {
          out.push({ name: o.name || 'group', x: +o.position.x.toFixed(1), y: +o.position.y.toFixed(3), z: +o.position.z.toFixed(1) });
        }
      });
      return out.slice(0, 12);
    })(),
  };
});
await page.screenshot({ path: '/tmp/pond_car.png' });
await page.evaluate(() => {
  const g = window.__GAME;
  g.debugSetFree(-30.5, 1.4, -40.0, -34, 2.7, -44, 40);
  g.post.render(g.time);
});
await page.screenshot({ path: '/tmp/hut_snow.png' });
await page.evaluate(() => {
  const g = window.__GAME;
  g.car.pos.set(0, 0, 0);
  g.debugTeleport(0.5, 6.0, 0);
  g.simulate(1 / 60);
  g.updateCamera(1 / 60, true);
  g.post.render(g.time);
});
await page.screenshot({ path: '/tmp/offroad_car.png' });
const off = await page.evaluate(() => {
  const g = window.__GAME;
  return { x: +g.car.pos.x.toFixed(1), y: +g.car.pos.y.toFixed(3), z: +g.car.pos.z.toFixed(1), ground: +g.world.groundAt(g.car.pos.x, g.car.pos.z).toFixed(3) };
});
console.log(JSON.stringify({ data, off }));
await browser.disconnect();
