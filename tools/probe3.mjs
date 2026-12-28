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
  const road = g.scene.children.find((c) => c.name === 'road');
  const terrain = g.scene.getObjectByName('terrain');
  const banks = road.children.find((c) => c.name === 'banks');
  const mesh = road.children[0];
  const carPos = g.car.pos.clone();
  const out = { car: [+carPos.x.toFixed(1), +carPos.y.toFixed(1), +carPos.z.toFixed(1)] };

  function nearestVertexY(m, x, z) {
    const p = m.geometry.attributes.position;
    let best = 1e9, by = 0, bx = 0, bz = 0;
    for (let i = 0; i < p.count; i++) {
      const dx = p.getX(i) - x, dz = p.getZ(i) - z;
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; by = p.getY(i); bx = p.getX(i); bz = p.getZ(i); }
    }
    return { y: +by.toFixed(3), d: +Math.sqrt(best).toFixed(2), at: [+bx.toFixed(1), +bz.toFixed(1)] };
  }
  out.roadNearest = nearestVertexY(mesh, carPos.x, carPos.z);
  out.terrainNearest = nearestVertexY(terrain, carPos.x, carPos.z);
  out.bankNearest = nearestVertexY(banks, carPos.x, carPos.z);
  out.analytic = {
    terrain: +g.world.terrain.heightAt(carPos.x, carPos.z).toFixed(3),
    sample: +g.world.sampleHeight(carPos.x, carPos.z).toFixed(3),
    road: +g.world.road.nearest(carPos.x, carPos.z, 12).y.toFixed(3),
    d: +g.world.road.nearest(carPos.x, carPos.z, 12).dist.toFixed(2),
  };

  const n = banks.geometry.attributes.normal;
  let ny = 0;
  for (let i = 0; i < n.count; i++) ny += n.getY(i);
  out.bankAvgNormalY = +(ny / n.count).toFixed(2);

  const tex = g.materials.road.map.image;
  const c = document.createElement('canvas'); c.width = tex.width; c.height = tex.height;
  const ctx = c.getContext('2d'); ctx.drawImage(tex, 0, 0);
  out.roadCenterPixels = [[256, 512], [256, 100], [256, 900], [40, 500], [470, 500]].map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data));
  out.roadMapSize = [tex.width, tex.height];
  out.roadMatColor = g.materials.road.color.getHexString();
  out.lightsNear = g.world.pointPool.map((l) => ({ i: +l.intensity.toFixed(1), d: +Math.hypot(l.position.x - carPos.x, l.position.z - carPos.z).toFixed(1), y: +l.position.y.toFixed(1) }));
  return out;
});
console.log(JSON.stringify(info, null, 1));
await browser.disconnect();
