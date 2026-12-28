import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const specFile = process.argv[2];
const shots = JSON.parse(fs.readFileSync(specFile, 'utf8'));
const url = process.env.URL || 'http://127.0.0.1:5173/?dpr=1&quality=high';

const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
let page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') console.log('PAGE', m.text()); });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
let ready = false;
for (let i = 0; i < 240; i++) {
  try { ready = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)); } catch (e) { ready = false; }
  if (ready) break;
  await new Promise((r) => setTimeout(r, 500));
}
if (!ready) throw new Error('game not ready');
await page.evaluate(() => {
  document.getElementById('ui').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  __GAME.state = 'paused';
  __GAME.freeze = true;
});
for (const s of shots) {
  if (s.js) await page.evaluate('(() => {' + s.js + '})()');
  await new Promise((r) => setTimeout(r, s.wait || 400));
  await page.screenshot({ path: s.out });
  console.log('saved', s.out);
}
await browser.disconnect();
