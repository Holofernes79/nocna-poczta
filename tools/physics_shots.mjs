import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.bringToFront();
const boot = async () => {
  await page.reload({ waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 120; i++) {
    const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
    if (ok) break;
    await new Promise((r) => setTimeout(r, 400));
  }
  await new Promise((r) => setTimeout(r, 700));
  await page.evaluate(() => {
    const g = window.__GAME;
    document.getElementById('loading').style.display = 'none';
    document.getElementById('title').classList.add('hidden');
    document.getElementById('title').style.display = 'none';
    document.getElementById('ui').classList.remove('hidden');
    g.state = 'playing';
    g.updateDeliveryHud();
  });
  await new Promise((r) => setTimeout(r, 1100));
};
await boot();
const rev = await page.evaluate(() => {
  const g = window.__GAME;
  g.freeze = true;
  g.debugTeleport(0.945, 0, 0);
  g.input.throttle = -1; g.input.steer = 0;
  for (let i = 0; i < 100; i++) { g.simulate(1 / 60); g.updateCamera(1 / 60); }
  g.post.render(g.time);
  const car = g.car;
  const fwd = { x: Math.sin(car.yaw), z: Math.cos(car.yaw) };
  const ox = g.camera.position.x - car.pos.x, oz = g.camera.position.z - car.pos.z;
  const lx = g.camLook.x - g.camera.position.x, lz = g.camLook.z - g.camera.position.z;
  return {
    camReverse: +g.camReverse.toFixed(2),
    speed: +car.forwardVel.toFixed(2),
    camOffsetForward: +(ox * fwd.x + oz * fwd.z).toFixed(2),
    lookForward: +(lx * fwd.x + lz * fwd.z).toFixed(2),
    camera: [g.camera.position.x.toFixed(1), g.camera.position.y.toFixed(1), g.camera.position.z.toFixed(1)],
    car: [car.pos.x.toFixed(1), car.pos.z.toFixed(1)],
  };
});
await page.screenshot({ path: '/tmp/reverse_cam.png' });

await boot();
const drift = await page.evaluate(() => {
  const g = window.__GAME;
  g.freeze = true;
  g.debugTeleport(0.945, 0, 0);
  g.car.forwardVel = 12;
  g.input.throttle = 0; g.input.steer = 1; g.input.handbrake = true;
  const yaw0 = g.car.yaw;
  for (let i = 0; i < 50; i++) { g.simulate(1 / 60); g.updateCamera(1 / 60); }
  g.freeze = true;
  const c = g.car;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const right = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) };
  g.debugSetFree(
    c.pos.x + right.x * 8.5 - fwd.x * 3.0, c.pos.y + 4.4, c.pos.z + right.z * 8.5 - fwd.z * 3.0,
    c.pos.x, c.pos.y + 0.45, c.pos.z, 48,
  );
  g.post.render(g.time);
  return {
    yawDelta: +((g.car.yaw - yaw0) * 180 / Math.PI).toFixed(1),
    speed: +g.car.forwardVel.toFixed(2),
    lateral: +g.car.lateralVel.toFixed(2),
    frontSpin: +g.car.frontSpin.toFixed(2), rearSpin: +g.car.rearSpin.toFixed(2),
    marks: g.skids.cursor, offroad: +g.car.offroad.toFixed(2),
    steer: +(g.car.steer * 180 / Math.PI).toFixed(1),
  };
});
await page.screenshot({ path: '/tmp/handbrake_drift.png' });

await boot();
const lock = await page.evaluate(() => {
  const g = window.__GAME;
  g.freeze = true;
  g.debugTeleport(0.945, 0, 0);
  g.car.forwardVel = 0;
  g.input.throttle = 0; g.input.steer = 1; g.input.handbrake = false;
  for (let i = 0; i < 50; i++) { g.simulate(1 / 60); g.updateCamera(1 / 60); }
  g.freeze = true;
  const car = g.car;
  const fwd = { x: Math.sin(car.yaw), z: Math.cos(car.yaw) };
  const right = { x: Math.cos(car.yaw), z: -Math.sin(car.yaw) };
  g.debugSetFree(
    car.pos.x + fwd.x * 3.8 + right.x * 2.7, car.pos.y + 1.15, car.pos.z + fwd.z * 3.8 + right.z * 2.7,
    car.pos.x + fwd.x * 1.5, car.pos.y + 0.35, car.pos.z + fwd.z * 1.5, 42,
  );
  g.post.render(g.time);
  const front = g.car.wheels.find((w) => w.front);
  const rear = g.car.wheels.find((w) => !w.front);
  return { steer: +(g.car.steer * 180 / Math.PI).toFixed(1), frontPivot: +(front.pivot.rotation.y * 180 / Math.PI).toFixed(1), rearPivot: +(rear.pivot.rotation.y * 180 / Math.PI).toFixed(1) };
});
await page.screenshot({ path: '/tmp/steer_lock.png' });
console.log(JSON.stringify({ rev, drift, lock }));
await browser.disconnect();
