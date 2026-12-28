import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

// usage: node tools/shot.mjs out.png [js-to-run-before-shot]
const out = process.argv[2] || 'shot.png';
const js = process.argv[3] || '';
const url = process.env.URL || 'http://127.0.0.1:5173/?dpr=1&quality=high';

const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
let page = pages.find((p) => p.url().includes('127.0.0.1:5173'));
if (!page) page = await browser.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
page.removeAllListeners('console');
page.removeAllListeners('pageerror');
page.on('console', (m) => { console.log('PAGE', m.type(), m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR', e.stack || e.message));
await page.evaluateOnNewDocument(() => {
  window.__ERRORS = [];
  window.addEventListener('error', (ev) => window.__ERRORS.push(ev.error ? ev.error.stack : ev.message));
  window.addEventListener('unhandledrejection', (ev) => window.__ERRORS.push(String(ev.reason && ev.reason.stack || ev.reason)));
});
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
let ready = false;
for (let i = 0; i < 240; i++) {
  try { ready = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)); } catch (e) { ready = false; }
  if (ready) break;
  await new Promise((r) => setTimeout(r, 500));
}
if (!ready) { console.log('NOT READY; errors:', await page.evaluate(() => window.__ERRORS)); throw new Error('game not ready'); }
await new Promise((r) => setTimeout(r, 200));
if (js) await page.evaluate(js);
await new Promise((r) => setTimeout(r, 950));
await page.screenshot({ path: out });
console.log('saved', out);
await browser.disconnect();
