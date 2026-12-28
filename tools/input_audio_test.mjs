import puppeteer from 'puppeteer-core';
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
const pages = (await browser.pages()).filter((p) => p.url().startsWith('http'));
const page = pages.find((p) => p.url().includes('127.0.0.1:5173')) || (await browser.newPage());
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.bringToFront();
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 120; i++) {
  const ok = await page.evaluate(() => !!(window.__GAME && window.__GAME.ready)).catch(() => false);
  if (ok) break;
  await new Promise((r) => setTimeout(r, 400));
}
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  window.__keyLog = [];
  window.addEventListener('keydown', (e) => window.__keyLog.push({ type: 'down', code: e.code, key: e.key, prevented: e.defaultPrevented }));
  window.addEventListener('keypress', (e) => window.__keyLog.push({ type: 'press', code: e.code, key: e.key, prevented: e.defaultPrevented }));
});
for (const k of ['w', 'a', 's', 'd']) {
  await page.keyboard.press(k);
  await new Promise((r) => setTimeout(r, 120));
}
const before = await page.evaluate(() => {
  const g = window.__GAME;
  return { state: g.state, log: window.__keyLog.slice(0, 12), ctx: g.audio.ctx ? g.audio.ctx.state : null, audioStarted: g.audio.started };
});
await page.keyboard.press('Space');
await new Promise((r) => setTimeout(r, 1600));
const after = await page.evaluate(() => {
  const g = window.__GAME;
  return {
    state: g.state,
    ctx: g.audio.ctx ? g.audio.ctx.state : null,
    gain: g.audio.master ? +g.audio.master.gain.value.toFixed(2) : null,
    muted: g.audio.muted,
    volume: g.audio.volume,
    dest: document.querySelector('#destination .dest-name').textContent,
    log: window.__keyLog,
    errors: window.__ERRORS || [],
  };
});
await page.screenshot({ path: '/tmp/input_audio.png' });
console.log(JSON.stringify({ before, after, errors: errors.slice(0, 5) }));
await browser.disconnect();
