import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.bringToFront();
await page.reload({ waitUntil: 'domcontentloaded' });
let ready = false;
for (let i = 0; i < 120; i++) {
  ready = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ready) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 1200));
const s = await page.evaluate(() => ({
  ready: !!(window.__GAME && window.__GAME.ready),
  state: window.__GAME.state,
  title: getComputedStyle(document.getElementById('title')).display,
  loading: getComputedStyle(document.getElementById('loading')).display,
}));
console.log(JSON.stringify(s));
await browser.disconnect();
