import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = await browser.pages();
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || pages.find((p) => p.url().includes('Nocna-Poczta.html'));
await page.bringToFront();
const m = await page.evaluate(() => {
  const g = window.__GAME;
  const r = g.renderer;
  const gl = r.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  r.info.autoReset = false;
  r.info.reset();
  g.post.render(g.time);
  const info = { calls: r.info.render.calls, tris: r.info.render.triangles, points: r.info.render.points, lines: r.info.render.lines };
  r.info.autoReset = true;
  const road = g.world.road;
  const keys = Object.keys(g).filter((k) => /build|time|ms|perf/i.test(k));
  return {
    info,
    gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    roadLength: road.length ? +road.length.toFixed(1) : null,
    roadPoints: road.ctrl ? road.ctrl.length : null,
    houses: g.world.layout.houses.length,
    trees: g.world.layout.trees.length,
    targets: g.targets.length,
    lights: g.world.pointPool ? g.world.pointPool.length : null,
    car: { wheelR: g.car.wheels[0].pivot.position.y, base: g.car.wheelbase, glb: g.car.modelLoaded },
    perfKeys: keys,
    perf: Object.fromEntries(keys.map((k) => [k, typeof g[k] === 'number' ? g[k] : String(g[k]).slice(0, 60)])),
    buildInfo: window.__BUILD_INFO || null,
    mem: { geometries: r.info.memory.geometries, textures: r.info.memory.textures, programs: r.info.programs ? r.info.programs.length : null },
  };
});
console.log(JSON.stringify(m));
await browser.disconnect();
