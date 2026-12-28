import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.goto('file:///Users/tomek-mac/Developer/nocna-poczta/eksport/Nocna-Poczta.html', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 80; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 1800));
await page.bringToFront();
await page.evaluate(() => {
  window.__keyLog = [];
  window.addEventListener('keydown', (e) => window.__keyLog.push({ type: 'down', code: e.code, prevented: e.defaultPrevented }));
});
for (const k of ['w', 'a', 's', 'd']) {
  await page.keyboard.press(k);
  await new Promise((r) => setTimeout(r, 100));
}
await page.keyboard.press('Space');
await new Promise((r) => setTimeout(r, 1600));
const out = await page.evaluate(() => {
  const g = window.__GAME;
  return {
    ready: g.ready, state: g.state, car: g.car.modelLoaded,
    ctx: g.audio.ctx ? g.audio.ctx.state : null,
    gain: g.audio.master ? +g.audio.master.gain.value.toFixed(2) : null,
    muted: g.audio.muted, log: window.__keyLog,
  };
});
await page.screenshot({ path: '/tmp/single_audio.png' });
console.log(JSON.stringify({ out, errors: errors.slice(0, 4) }));
await browser.disconnect();
