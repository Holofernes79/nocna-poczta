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
const base = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = true;
  const b = g.beacon.group.position;
  g.debugSetFree(b.x + 5.5, b.y + 5.5, b.z + 5.5, b.x, b.y + 2.6, b.z, 48);
  return { x: b.x, y: b.y, z: b.z };
});
const shot = async (t, path) => {
  const info = await page.evaluate((tt) => {
    const g = window.__GAME;
    g.beacon.update(tt);
    g.post.render(g.time);
    return { t: tt, localY: +g.beacon.arrow.position.y.toFixed(2), opacity: +g.beacon.arrowMat.opacity.toFixed(2) };
  }, t);
  await page.screenshot({ path });
  return info;
};
const top = await shot(0.48, '/tmp/arrow_top2.png');
const bottom = await shot(1.8, '/tmp/arrow_bottom2.png');
console.log(JSON.stringify({ base, top, bottom }));
await browser.disconnect();
