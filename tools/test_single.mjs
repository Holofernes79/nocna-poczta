import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.goto('file:///Users/tomek-mac/Developer/nocna-poczta/eksport/Nocna-Poczta.html', { waitUntil: 'domcontentloaded' });
let ready = false;
for (let i = 0; i < 60; i++) {
  ready = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ready) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 2500));
const state = await page.evaluate(() => {
  const g = window.__GAME;
  return {
    ready: !!(g && g.ready),
    carLoaded: g ? g.car.modelLoaded : null,
    title: document.getElementById('title').className,
    loading: getComputedStyle(document.getElementById('loading')).display,
    gl: g ? g.renderer.getContext().getParameter(g.renderer.getContext().VERSION) : null,
    glb: g ? g.car.model.children.length : null,
  };
});
await page.screenshot({ path: '/tmp/single_title.png' });
await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').classList.add('hidden');
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = false;
  g.debugTeleport(0.948, 0, 0);
  for (let i = 0; i < 30; i++) g.simulate(1 / 60);
  g.freeze = true;
  g.post.render(g.time);
});
await new Promise((r) => setTimeout(r, 1000));
await page.screenshot({ path: '/tmp/single_play.png' });
console.log(JSON.stringify({ state, errors: errors.slice(0, 5) }));
await browser.disconnect();
