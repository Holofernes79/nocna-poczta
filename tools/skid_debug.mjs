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
  g.post.render(g.time);
  const m = g.skids.mesh;
  const used = g.skids.cursor > 0 ? 0 : 1;
  const p = m.geometry.attributes.position.array;
  const birth = m.geometry.attributes.aBirth.array;
  const st = m.geometry.attributes.aStrength.array;
  return {
    parent: m.parent ? m.parent.type : null,
    visible: m.visible,
    renderOrder: m.renderOrder,
    matType: m.material.type,
    transparent: m.material.transparent,
    depthTest: m.material.depthTest,
    drawRange: m.geometry.drawRange,
    count: m.geometry.attributes.position.count,
    firstPos: Array.from(p.slice(0, 18)).map((n) => +n.toFixed(2)),
    firstBirth: Array.from(birth.slice(0, 6)),
    firstStrength: Array.from(st.slice(0, 6)),
    cursor: g.skids.cursor,
    time: +g.time.toFixed(2),
    uTime: m.material.uniforms.uTime.value,
    car: [c.pos.x.toFixed(1), c.pos.y.toFixed(2), c.pos.z.toFixed(1)],
    firstY: +p[1].toFixed(2),
    groundAtFirst: (() => {
      const x = p[0], z = p[2];
      return +g.world.groundAt(x, z).toFixed(2);
    })(),
  };
});
await page.screenshot({ path: '/tmp/skid_debug_a.png' });
const red = await page.evaluate(() => {
  const g = window.__GAME;
  const m = g.skids.mesh;
  m.material.fragmentShader = 'void main(){ gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); }';
  m.material.transparent = false;
  m.material.depthTest = false;
  m.material.depthWrite = false;
  m.material.needsUpdate = true;
  m.renderOrder = 999;
  g.post.render(g.time);
  return { updated: true };
});
await page.screenshot({ path: '/tmp/skid_debug_red.png' });
console.log(JSON.stringify({ info, red }));
await browser.disconnect();
