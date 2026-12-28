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
const info = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = true;
  g.cameraMode = 2;
  g.debugTeleport(0.945, 0, 0);
  g.updateCamera(1 / 60, true);
  g.post.render(g.time);
  const car = g.car;
  const boxes = [];
  car.model.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    const inv = car.chassis.matrixWorld.clone().invert();
    b.applyMatrix4(inv);
    const m = o.material;
    boxes.push({
      name: o.name, mat: m && m.name, transparent: m && m.transparent, opacity: m && m.opacity,
      side: m && m.side, depthWrite: m && m.depthWrite, depthTest: m && m.depthTest,
      min: [+b.min.x.toFixed(2), +b.min.y.toFixed(2), +b.min.z.toFixed(2)],
      max: [+b.max.x.toFixed(2), +b.max.y.toFixed(2), +b.max.z.toFixed(2)],
    });
  });
  window.__CAR = car;
  return { boxes: boxes.filter((b) => b.max[2] > 0.9 && b.max[1] > 0.85), cam: g.camera.position.toArray().map((n) => +n.toFixed(2)) };
});
await page.screenshot({ path: '/tmp/bonnet_a.png' });
await page.evaluate(() => { window.__GAME.beams.group.visible = false; window.__GAME.post.render(window.__GAME.time); });
await page.screenshot({ path: '/tmp/bonnet_b.png' });
await page.evaluate(() => {
  const car = window.__CAR;
  car.model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    if (o.material.name === 'paint') {
      o.material.transparent = false;
      o.material.opacity = 1;
      o.material.side = 0;
      o.material.depthWrite = true;
      o.material.needsUpdate = true;
    }
  });
  window.__GAME.camera.near = 0.25;
  window.__GAME.camera.updateProjectionMatrix();
  window.__GAME.post.render(window.__GAME.time);
});
await page.screenshot({ path: '/tmp/bonnet_c.png' });
console.log(JSON.stringify(info));
await browser.disconnect();
