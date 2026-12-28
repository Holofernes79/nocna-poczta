import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
try { await page.reload({ waitUntil: 'domcontentloaded' }); } catch (e) {}
for (let i = 0; i < 120; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 500));
}
const data = await page.evaluate(() => {
  const g = window.__GAME;
  const grp = g.scene.children.find((c) => c.name === 'mountains');
  const mesh = grp.children[0];
  const tex = mesh.material.map;
  const img = tex.image;
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  c.getContext('2d').drawImage(img, 0, 0);
  return {
    url: c.toDataURL('image/png'),
    flipY: tex.flipY,
    meshY: mesh.position.y,
    mat: { transparent: mesh.material.transparent, side: mesh.material.side, depthWrite: mesh.material.depthWrite },
    cam: [g.camera.position.x, g.camera.position.y, g.camera.position.z],
    geoBox: (() => { mesh.geometry.computeBoundingBox(); const b = mesh.geometry.boundingBox; return [b.min.y, b.max.y]; })(),
  };
});
fs.writeFileSync('/tmp/pano.png', Buffer.from(data.url.split(',')[1], 'base64'));
delete data.url;
console.log(JSON.stringify(data));
await browser.disconnect();
