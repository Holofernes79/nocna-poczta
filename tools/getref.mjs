import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const targets = [
  'https://platform.twitter.com/embed/Tweet.html?id=2136507271966564771&dnt=true',
  'https://x.com/Voxyz_ai/status/2136507271966564771',
];
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
let page = await browser.newPage();
await page.setViewport({ width: 1280, height: 1100, deviceScaleFactor: 2 });
for (const url of targets) {
  try {
    console.log('opening', url);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await new Promise((r) => setTimeout(r, 6000));
    const info = await page.evaluate(() => {
      const imgs = [...document.querySelectorAll('img')].map((i) => ({ src: i.currentSrc || i.src, w: i.naturalWidth, h: i.naturalHeight, alt: i.alt })).filter((i) => i.src && !i.src.startsWith('data:'));
      const videos = [...document.querySelectorAll('video')].map((v) => ({ src: v.currentSrc || v.src, poster: v.poster }));
      return { title: document.title, text: document.body.innerText.slice(0, 600), imgs, videos };
    });
    console.log(JSON.stringify(info, null, 1).slice(0, 4000));
    await page.screenshot({ path: '/tmp/xref.png' });
    console.log('shot /tmp/xref.png');
    if (info.imgs.some((i) => i.w > 400)) break;
  } catch (e) { console.log('ERR', e.message); }
}
await page.close();
await browser.disconnect();
