import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR: ' + String(e)));
page.on('console', (m) => logs.push(m.type().toUpperCase() + ': ' + m.text()));
await page.setViewport({ width: 1200, height: 800 });
await page.goto('file:///Users/tomek-mac/Developer/nocna-poczta/eksport/Nocna-Poczta.html', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 4000));
const d = await page.evaluate(() => ({
  title: document.title,
  game: typeof window.__GAME,
  scripts: Array.from(document.scripts).map((s) => ({ type: s.type, len: s.textContent.length })),
  body: document.body.innerText.slice(0, 160),
  loading: getComputedStyle(document.getElementById('loading')).display,
}));
console.log(JSON.stringify({ d, logs: logs.slice(0, 10) }));
await page.screenshot({ path: '/tmp/single_diag.png' });
await browser.disconnect();
