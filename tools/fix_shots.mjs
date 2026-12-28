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
const boot = async () => {
  await page.evaluate(() => {
    const g = window.__GAME;
    document.getElementById('loading').style.display = 'none';
    document.getElementById('title').style.display = 'none';
    document.getElementById('ui').classList.remove('hidden');
    g.state = 'playing'; g.freeze = true;
    g.debugTeleport(0.945, 0, 0);
    g.cameraMode = 0;
    g.updateCamera(1 / 60, true);
    g.post.render(g.time);
  });
};
await boot();
await page.screenshot({ path: '/tmp/beam_fix.png' });
const beamInfo = await page.evaluate(() => {
  const g = window.__GAME;
  return g.beams.cones.map((c) => {
    const p = new g.camera.position.constructor();
    c.getWorldPosition(p);
    return { visible: g.beams.group.visible, x: +p.x.toFixed(2), z: +p.z.toFixed(2), rotY: +c.parent.rotation.y.toFixed(3) };
  });
});
await page.evaluate(() => {
  const g = window.__GAME;
  g.cameraMode = 2;
  g.updateCamera(1 / 60, true);
  g.post.render(g.time);
});
await page.screenshot({ path: '/tmp/bonnet_fix.png' });
const bonnetInfo = await page.evaluate(() => {
  const g = window.__GAME;
  return { mode: g.cameraMode, beamsVisible: g.beams.group.visible, near: g.camera.near };
});
const beaconInfo = await page.evaluate(() => {
  const g = window.__GAME;
  const b = g.beacon.group.position;
  g.freeze = true;
  g.debugSetFree(b.x + 2.8, b.y + 3.2, b.z + 3.2, b.x, b.y + 2.1, b.z, 42);
  g.post.render(g.time);
  const head = g.beacon.arrow.children[1];
  return { beacon: [+b.x.toFixed(1), +b.y.toFixed(1), +b.z.toFixed(1)], headRotX: +head.rotation.x.toFixed(2), headY: +head.position.y.toFixed(2), shaftY: +g.beacon.arrow.children[0].position.y.toFixed(2) };
});
await page.screenshot({ path: '/tmp/beacon_fix.png' });
console.log(JSON.stringify({ beamInfo, bonnetInfo, beaconInfo }));
await browser.disconnect();
