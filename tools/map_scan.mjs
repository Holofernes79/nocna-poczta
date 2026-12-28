import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.bringToFront();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 120; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 900));
const out = await page.evaluate(() => {
  const g = window.__GAME;
  document.getElementById('loading').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  document.getElementById('ui').classList.remove('hidden');
  g.state = 'playing'; g.freeze = true;
  const w = g.world;
  const snow = w.snowSampler;
  const base = w.base;
  const road = w.road;
  const iceAt = (x, z) => {
    const pr = base.pondPR(x, z);
    if (pr >= 1.045) return -Infinity;
    return -0.03 - (1 - Math.min(1, pr / 1.045)) * 0.06;
  };
  const visibleAt = (x, z) => {
    let v = snow(x, z);
    const iy = iceAt(x, z);
    if (iy > v) v = iy;
    const rn = road.nearest(x, z, 10);
    if (rn && rn.dist < 5.1) {
      const ry = rn.y + 0.035;
      if (rn.dist <= 3.1 - 0.2) return ry;
      if (ry > v) v = ry;
    }
    return v;
  };
  const worst = [];
  let under = 0, over = 0, total = 0;
  let minGap = 0, maxGap = 0;
  const step = 8;
  for (let x = -560; x <= 560; x += step) {
    for (let z = -560; z <= 560; z += step) {
      const gy = w.groundAt(x, z);
      const vy = visibleAt(x, z);
      const gap = gy - vy;
      total++;
      if (gap < -0.02) { under++; worst.push({ x, z, gap: +gap.toFixed(3), gy: +gy.toFixed(2), vy: +vy.toFixed(2), kind: 'under' }); }
      else if (gap > 0.06) { over++; if (worst.length < 20) worst.push({ x, z, gap: +gap.toFixed(3), gy: +gy.toFixed(2), vy: +vy.toFixed(2), kind: 'over' }); }
      if (gap < minGap) minGap = gap;
      if (gap > maxGap) maxGap = gap;
    }
  }
  worst.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  const obj = [];
  const inspect = (arr, label, yKey = 'y') => {
    for (const o of arr.slice(0, 400)) {
      const sy = snow(o.x, o.z);
      const y = o[yKey];
      const gap = y - sy;
      if (gap < -0.05 || gap > 0.08) obj.push({ label, x: +o.x.toFixed(1), z: +o.z.toFixed(1), y: +y.toFixed(2), snow: +sy.toFixed(2), gap: +gap.toFixed(3) });
    }
  };
  inspect(w.layout.trees, 'tree');
  inspect(w.layout.lamps, 'lamp');
  inspect(w.layout.poles, 'pole');
  inspect([w.layout.villageTree], 'villageTree');
  inspect([w.layout.snowman], 'snowman');
  inspect(w.layout.houses.map((h) => ({ x: h.mailbox.x, z: h.mailbox.z, y: h.mailbox.y })), 'mailbox');
  obj.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  const centerUnder = [];
  for (let x = -140; x <= 140; x += 4) {
    for (let z = -130; z <= 110; z += 4) {
      const gy = w.groundAt(x, z);
      const vy = visibleAt(x, z);
      const gap = gy - vy;
      if (gap < -0.02 || gap > 0.06) centerUnder.push({ x, z, gap: +gap.toFixed(3), kind: gap < 0 ? 'under' : 'over' });
    }
  }
  return {
    total, under, over, minGap: +minGap.toFixed(3), maxGap: +maxGap.toFixed(3),
    worst: worst.slice(0, 12), objects: obj.slice(0, 12), centerBad: centerUnder.slice(0, 12),
    centerBadCount: centerUnder.length,
  };
});
console.log(JSON.stringify({ out, errors: errors.slice(0, 4) }));
await browser.disconnect();
