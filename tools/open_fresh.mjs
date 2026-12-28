import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR: ' + String(e)));
page.on('console', (m) => logs.push(m.type().toUpperCase() + ': ' + m.text()));
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.bringToFront();
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
let ready = false;
for (let i = 0; i < 80; i++) {
  ready = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ready) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 1400));
const s = await page.evaluate(() => ({
  url: location.href,
  ready: !!(window.__GAME && window.__GAME.ready),
  state: window.__GAME ? window.__GAME.state : null,
  title: document.getElementById('title') ? document.getElementById('title').className : null,
  loading: document.getElementById('loading') ? getComputedStyle(document.getElementById('loading')).display : null,
  body: document.body.innerText.slice(0, 120),
})).catch((e) => ({ err: String(e) }));
console.log(JSON.stringify({ s, logs: logs.slice(0, 8) }));
await page.screenshot({ path: '/tmp/title_final.png' });
await browser.disconnect();
