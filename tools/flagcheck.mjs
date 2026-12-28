import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
await page.setViewport({ width: 1400, height: 800, deviceScaleFactor: 1 });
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
  g.state = 'playing';
  g.freeze = true;
  const s = g.world.road.atT(0.982);
  const c = s.p, r = s.right;
  g.camera.position.set(c.x + r.x * 3.4 + s.t.x * 1.2, c.y + 3.0, c.z + r.z * 3.4 + s.t.z * 1.2);
  g.camera.lookAt(c.x + s.t.x * 1.2, c.y + 5.15, c.z + s.t.z * 1.2);
  g.camera.fov = 48; g.camera.updateProjectionMatrix();
  const grp = g.world.pennants.group;
  const mesh = grp.children.find((o) => o.isMesh && o.material && o.material.type === 'ShaderMaterial');
  g.world.pennants.update(0.0);
  g.post.render(0.0);
  return {
    children: grp.children.length,
    meshType: mesh ? mesh.type : null,
    matType: mesh ? mesh.material.type : null,
    uTime: mesh ? mesh.material.uniforms.uTime.value : null,
    hang: mesh ? Array.from(mesh.geometry.attributes.aHang.array.slice(0, 9)) : null,
    posY: mesh ? Array.from(mesh.geometry.attributes.position.array.slice(1, 10)).map((n) => +n.toFixed(2)) : null,
    shader: mesh ? mesh.material.vertexShader.includes('aHang') : null,
  };
});
await page.screenshot({ path: '/tmp/flags0.png' });
await page.evaluate(() => {
  const g = window.__GAME;
  g.world.pennants.update(2.0);
  g.post.render(2.0);
});
await page.screenshot({ path: '/tmp/flags2.png' });
console.log(JSON.stringify(info));
await browser.disconnect();
