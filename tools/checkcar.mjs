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
await new Promise((r) => setTimeout(r, 600));
const out = await page.evaluate(() => {
  const g = window.__GAME;
  g.debugTeleport(0.965, 0, 0);
  const c = g.car;
  c.group.updateMatrixWorld(true);
  const e = c.model.matrixWorld.elements;
  const xf = (x, y, z) => ({
    x: e[0] * x + e[4] * y + e[8] * z + e[12],
    y: e[1] * x + e[5] * y + e[9] * z + e[13],
    z: e[2] * x + e[6] * y + e[10] * z + e[14],
  });
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const head = xf(1.57, 0.8, 0.42);
  const tail = xf(-1.55, 0.7, 0.44);
  const proj = (p) => +(((p.x - c.pos.x) * fwd.x + (p.z - c.pos.z) * fwd.z)).toFixed(2);
  return {
    yaw: +c.yaw.toFixed(2),
    headAlongFwd: proj(head), tailAlongFwd: proj(tail),
    headWorld: { x: +head.x.toFixed(1), z: +head.z.toFixed(1) },
    tailWorld: { x: +tail.x.toFixed(1), z: +tail.z.toFixed(1) },
    car: { x: +c.pos.x.toFixed(1), z: +c.pos.z.toFixed(1) },
  };
});
console.log(JSON.stringify(out));
await browser.disconnect();
