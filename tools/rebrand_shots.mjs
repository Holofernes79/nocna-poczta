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
await new Promise((r) => setTimeout(r, 1400));
const titleInfo = await page.evaluate(() => {
  const g = window.__GAME;
  const foot = document.querySelector('.title-foot');
  return {
    ready: g.ready, state: g.state,
    titleFoot: foot ? foot.innerText.replace(/\s+/g, ' ').trim() : null,
    loading: getComputedStyle(document.getElementById('loading')).display,
  };
});
await page.screenshot({ path: '/tmp/report_img/cover_new.png' });
const arrowInfo = await page.evaluate(() => {
  const g = window.__GAME;
  g.beacon.setTarget(0, 0, 0);
  const out = [];
  for (const t of [0, 0.48, 0.96, 1.44, 1.8]) {
    g.beacon.update(t);
    out.push({
      t: +t.toFixed(2),
      localY: +g.beacon.arrow.position.y.toFixed(2),
      opacity: +g.beacon.arrowMat.opacity.toFixed(2),
      tipWorldY: +(g.beacon.arrow.position.y + 0.395).toFixed(2),
    });
  }
  g.beacon.hide();
  return out;
});
console.log(JSON.stringify({ titleInfo, arrowInfo }));
await browser.disconnect();
