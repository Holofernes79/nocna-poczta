import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.bringToFront();
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 120; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 800));
const out = await page.evaluate(() => {
  const g = window.__GAME;
  const car = g.car;
  const flat = () => 0;
  const run = (speed, steer, hb, sec) => {
    car.reset(0, 0, 0, 0);
    car.offroad = 0;
    car.forwardVel = speed;
    car.lateralVel = 0;
    car.throttleSm = 0;
    car.steerInputSmooth = 0;
    const yaw0 = car.yaw;
    let dist = 0;
    let lx = car.pos.x, lz = car.pos.z;
    const dt = 1 / 60;
    for (let i = 0; i < sec * 60; i++) {
      car.update(dt, { throttle: 0, steer, handbrake: hb }, flat, [], 1);
      dist += Math.hypot(car.pos.x - lx, car.pos.z - lz);
      lx = car.pos.x; lz = car.pos.z;
    }
    const yaw = car.yaw - yaw0;
    return {
      yaw: +(yaw * 180 / Math.PI).toFixed(1),
      yawRate: +(yaw / sec).toFixed(2),
      lateral: +car.lateralVel.toFixed(2),
      speed: +car.forwardVel.toFixed(2),
      dist: +dist.toFixed(1),
      radius: Math.abs(yaw) > 0.02 ? +(dist / Math.abs(yaw)).toFixed(2) : null,
      steer: +(car.steer * 180 / Math.PI).toFixed(1),
      frontPivot: +(car.wheels.find((w) => w.front).pivot.rotation.y * 180 / Math.PI).toFixed(1),
      rearPivot: +(car.wheels.find((w) => !w.front).pivot.rotation.y * 180 / Math.PI).toFixed(1),
    };
  };
  const r4 = run(4, 1, false, 1.2);
  const r8 = run(8, 1, false, 1.2);
  const r10 = run(10, 1, false, 1.2);
  const hb10 = run(10, 1, true, 1.2);
  // rear lock / spin check
  car.reset(0, 0, 0, 0);
  car.offroad = 0;
  car.forwardVel = 10;
  const f0 = car.frontSpin, r0 = car.rearSpin;
  for (let i = 0; i < 30; i++) car.update(1 / 60, { throttle: 0, steer: 1, handbrake: true }, flat, [], 1);
  const lock = { frontMoved: +(car.frontSpin - f0).toFixed(2), rearMoved: +(car.rearSpin - r0).toFixed(2) };
  // drive slip check
  car.reset(0, 0, 0, 0);
  car.offroad = 0;
  car.forwardVel = 3;
  car.throttleSm = 1;
  const f1 = car.frontSpin, r1 = car.rearSpin;
  for (let i = 0; i < 30; i++) car.update(1 / 60, { throttle: 1, steer: 0, handbrake: false }, flat, [], 1);
  const drive = { frontMoved: +(car.frontSpin - f1).toFixed(2), rearMoved: +(car.rearSpin - r1).toFixed(2) };
  return { r4, r8, r10, hb10, lock, drive };
});
console.log(JSON.stringify(out));
await browser.disconnect();
