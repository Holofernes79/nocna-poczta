import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.bringToFront();
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 120; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
const v = await page.evaluate(() => {
  const g = window.__GAME;
  return { lang: g.lang, name0: g.targets[0].name, key: g.targets[0].name ? g.targets[0].name[g.lang] : null, uiLang: g.ui.lang };
});
console.log(JSON.stringify(v));
await browser.disconnect();
