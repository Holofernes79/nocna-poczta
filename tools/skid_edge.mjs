import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.bringToFront();
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 120; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 600));
const info = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').style.display = 'none';
  g.state = 'playing'; g.freeze = false;
  g.debugTeleport(0.30, 0, 0);
  const c = g.car;
  c.yaw += Math.PI / 2;
  c.group.rotation.y = c.yaw;
  g.input.throttle = 1; g.input.steer = 0.22;
  for (let i = 0; i < 220; i++) g.simulate(1 / 60);
  g.input.throttle = 0; g.input.steer = 0;
  for (let i = 0; i < 30; i++) g.simulate(1 / 60);
  g.freeze = true;
  const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  g.camera.position.set(c.pos.x - fwd.x * 10, c.pos.y + 4.0, c.pos.z - fwd.z * 10);
  g.camera.lookAt(c.pos.x, c.pos.y + 0.1, c.pos.z);
  g.camera.fov = 56; g.camera.updateProjectionMatrix();
  const m = g.skids.mesh;
  m.material.transparent = false; m.material.depthTest = false; m.material.needsUpdate = true;
  window.__SKID = m;
  const a = m.geometry.attributes.aU;
  return {
    uJs: Array.from(g.skids.u.slice(0, 18)).map((n) => +n.toFixed(2)),
    uAttr: Array.from(a.array.slice(0, 18)).map((n) => +n.toFixed(2)),
    itemSize: a.itemSize, count: a.count, normalized: a.normalized,
    birth: Array.from(m.geometry.attributes.aBirth.array.slice(0, 6)),
    strength: Array.from(m.geometry.attributes.aStrength.array.slice(0, 6)).map((n) => +n.toFixed(2)),
  };
});
// edge visualization
await page.evaluate(() => {
  const g = window.__GAME, m = window.__SKID;
  m.material.fragmentShader = 'varying float vU; void main(){ float e = smoothstep(0.0,0.26,vU) * (1.0 - smoothstep(0.74,1.0,vU)); gl_FragColor = vec4(e, 0.0, 0.0, 1.0); }';
  m.material.needsUpdate = true; g.post.render(g.time);
});
await page.screenshot({ path: '/tmp/skid_edge.png' });
// vA * edge visualization
await page.evaluate(() => {
  const g = window.__GAME, m = window.__SKID;
  m.material.fragmentShader = 'varying float vU; varying float vA; void main(){ float e = smoothstep(0.0,0.26,vU) * (1.0 - smoothstep(0.74,1.0,vU)); gl_FragColor = vec4(vA * e, 0.0, 0.0, 1.0); }';
  m.material.needsUpdate = true; g.post.render(g.time);
});
await page.screenshot({ path: '/tmp/skid_ae.png' });
console.log(JSON.stringify(info));
await browser.disconnect();
