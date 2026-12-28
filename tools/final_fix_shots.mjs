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
const prep = async (mode) => page.evaluate((m) => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = true;
  g.debugTeleport(0.945, 0, 0);
  g.cameraMode = m;
  g.simulate(0);
  g.updateCamera(1 / 60, true);
  g.post.render(g.time);
  return { mode: g.cameraMode, beamsVisible: g.beams.group.visible };
}, mode);
const bonnet = await prep(2);
await page.screenshot({ path: '/tmp/bonnet_final.png' });
const chase = await prep(0);
await page.screenshot({ path: '/tmp/beam_final.png' });
const beacon = await page.evaluate(() => {
  const g = window.__GAME;
  const b = g.beacon.group.position;
  g.debugSetFree(b.x + 2.8, b.y + 3.2, b.z + 3.2, b.x, b.y + 2.1, b.z, 42);
  g.post.render(g.time);
  return { arrowHeadRotX: g.beacon.arrow.children[1].rotation.x, hudArrow: document.querySelector('.dest-arrow') ? document.querySelector('.dest-arrow').getAttribute('d') : null };
});
await page.screenshot({ path: '/tmp/beacon_final.png' });
console.log(JSON.stringify({ bonnet, chase, beacon }));
await browser.disconnect();
