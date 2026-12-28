import puppeteer from 'puppeteer-core';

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
const info = await page.evaluate(() => {
  const g = window.__GAME;
  const lights = [];
  g.scene.traverse((o) => {
    if (o.isLight) lights.push({ t: o.type, i: +o.intensity.toFixed(2), d: o.distance, pos: [+o.position.x.toFixed(1), +o.position.y.toFixed(1), +o.position.z.toFixed(1)] });
  });
  const groups = {};
  g.scene.children.forEach((c) => {
    if (c.type === 'Group') {
      groups[c.name || 'group'] = c.children.slice(0, 6).map((m) => ({
        type: m.type, mat: m.material?.type, col: m.material?.color?.getHexString?.(),
        cnt: m.geometry?.attributes?.position?.count,
      }));
    }
  });
  const road = g.scene.children.find((c) => c.name === 'road');
  const roadMats = road ? road.children.map((m) => ({ n: m.name, mat: m.material.type, col: m.material.color?.getHexString(), map: !!m.material.map, cnt: m.geometry.attributes.position.count })) : null;
  return {
    lights,
    groups: Object.fromEntries(Object.entries(groups).filter(([k]) => ['trees', 'props', 'house', 'group', ''].includes(k)).slice(0, 2)),
    roadMats,
    calls: g.renderer.info.render.calls,
    tris: g.renderer.info.render.triangles,
    pointCount: g.world.pointPool.map((l) => +l.intensity.toFixed(1)),
  };
});
console.log(JSON.stringify(info, null, 1).slice(0, 5000));
await browser.disconnect();
