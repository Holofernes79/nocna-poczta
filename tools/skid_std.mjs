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
  const geo = m.geometry;
  const n = geo.attributes.position.count;
  const aBirth = geo.attributes.aBirth.array;
  const aStrength = geo.attributes.aStrength.array;
  const aU = geo.attributes.aU.array;
  const aV = geo.attributes.aV.array;
  const uv = new Float32Array(n * 2);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    uv[i * 2] = aU[i];
    uv[i * 2 + 1] = aV[i];
    col[i * 3] = aBirth[i] / 100;
    col[i * 3 + 1] = aStrength[i];
    col[i * 3 + 2] = 0;
  }
  const BufAttr = geo.attributes.position.constructor;
  geo.setAttribute('uv', new BufAttr(uv, 2));
  geo.setAttribute('color', new BufAttr(col, 3));
  m.material.vertexShader = `
    varying float vA;
    varying float vU;
    uniform float uTime;
    void main() {
      float birth = color.r * 100.0;
      float strength = color.g;
      float age = clamp((uTime - birth) / 26.0, 0.0, 1.0);
      vA = strength * (1.0 - age);
      vU = uv.x;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  m.material.fragmentShader = `
    varying float vA;
    varying float vU;
    void main() {
      float edge = smoothstep(0.0, 0.26, vU) * (1.0 - smoothstep(0.74, 1.0, vU));
      float a = vA * edge;
      if (a < 0.006) discard;
      gl_FragColor = vec4(0.015, 0.025, 0.05, a);
    }
  `;
  m.material.transparent = true;
  m.material.depthTest = true;
  m.material.needsUpdate = true;
  g.post.render(g.time);
  window.__SKID = m;
  return { n, uv0: Array.from(uv.slice(0, 6)), col0: Array.from(col.slice(0, 9)).map((x) => +x.toFixed(2)) };
});
await page.screenshot({ path: '/tmp/skid_std.png' });
console.log(JSON.stringify(info));
await browser.disconnect();
