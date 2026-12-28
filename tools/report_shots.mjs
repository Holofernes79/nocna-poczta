import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
await page.bringToFront();
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 140; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 1400));
const titleVisible = await page.evaluate(() => ({
  loading: getComputedStyle(document.getElementById('loading')).display,
  title: document.getElementById('title').className,
  ready: window.__GAME.ready,
}));
await page.screenshot({ path: '/tmp/report_title.png' });

const m = await page.evaluate(async () => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').classList.add('hidden');
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = false;
  g.debugTeleport(0.948, 0, 0);
  g.input.throttle = 0; g.input.steer = 0;
  for (let i = 0; i < 40; i++) g.simulate(1 / 60);
  g.freeze = true;
  g.post.render(g.time);
  const info = g.renderer.info;
  const keys = Object.keys(g.world);
  const layout = g.world.layout || {};
  let meshes = 0, instanced = 0, lights = 0;
  g.scene.traverse((o) => {
    if (o.isMesh) meshes++;
    if (o.isInstancedMesh) instanced++;
    if (o.isLight) lights++;
  });
  const t0 = performance.now();
  let frames = 0;
  await new Promise((res) => {
    const tick = () => { frames++; if (performance.now() - t0 < 1200) requestAnimationFrame(tick); else res(); };
    requestAnimationFrame(tick);
  });
  const fps = frames / ((performance.now() - t0) / 1000);
  return {
    calls: info.render.calls, tris: info.render.triangles, points: info.render.points,
    geometries: info.memory.geometries, textures: info.memory.textures,
    worldKeys: keys, houses: layout.houses ? layout.houses.length : null,
    trees: layout.trees ? layout.trees.length : null,
    targets: g.targets.length, meshes, instanced, lights, fps: +fps.toFixed(1),
    carLoaded: g.car.modelLoaded, wheelR: g.car.wheels[0] ? g.car.wheels[0].pivot.position.y : null,
  };
});
await new Promise((r) => setTimeout(r, 900));
await page.screenshot({ path: '/tmp/report_wide.png' });

const ov = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('ui').style.display = 'none';
  g.freeze = true;
  g.debugSetFree(70, 46, 235, -5, 2, 90, 52);
  g.post.render(g.time);
  return { cam: '70,46,235 -> -5,2,90' };
});
await page.screenshot({ path: '/tmp/report_overview.png' });
console.log(JSON.stringify({ titleVisible, m, ov }));
await browser.disconnect();
