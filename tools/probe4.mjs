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
  const merged = [...g.world.housePack.merged.entries()].map(([k, v]) => [k, v.attributes.position.count]);
  const grp = g.scene.children.find((c) => c.isGroup && c.children.some((m) => m.material === g.materials.windows[0]));
  const winMeshes = grp ? grp.children.filter((m) => m.material && m.material.type === 'MeshBasicMaterial').map((m) => ({
    mat: m.material.color.getHexString(), count: m.geometry.attributes.position.count,
    bbox: m.geometry.boundingBox ? [m.geometry.boundingBox.min.z.toFixed(1), m.geometry.boundingBox.max.z.toFixed(1)] : null,
    visible: m.visible, frustum: m.frustumCulled, side: m.material.side,
  })) : null;
  return {
    merged, winMeshes,
    winMats: g.materials.windows.map((m) => ({ c: m.color.getHexString(), map: !!m.map, side: m.side })),
    houseGroups: g.scene.children.filter((c) => c.isGroup).map((c) => c.name || c.type),
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.disconnect();
