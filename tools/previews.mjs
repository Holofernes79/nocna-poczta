// Pictures of the routes for the menu (public/previews): node tools/previews.mjs [url] [map,map] — run after changing a route
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const url = process.argv[2] || 'http://127.0.0.1:5180/', only = process.argv[3]?.split(','), b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], protocolTimeout: 100000 }); fs.mkdirSync('public/previews', { recursive: true });
const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 }); await p.goto(url); const ready = () => p.waitForFunction("window.game && game.state === 'menu' && !game.busy && game.car", { timeout: 60000 }); await ready();
const all = await p.evaluate(async () => { const f = game.frame.bind(game); game.frame = () => {}; window.f1 = f; game.perf.auto = false; game.touch.on = false; return (await import('/src/maps/index.js')).MAPS.map((m) => m.id); });
for (const id of only || all) {
  await p.evaluate((id) => { game.sel.map = id; return game.loadMap(id); }, id); await ready();
  const s = await p.evaluate(async () => { f1(1 / 60); game.rig.orbit = 0; f1(1 / 600); const a = [game.car.group, game.ao, game.head]; a.forEach((o) => { o.visible = false; }); game.post.render(game.world.scene, game.cam, game.r.toneMappingExposure); const c = document.querySelector('#scene'), blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.72)); a.forEach((o) => { o.visible = true; }); const u = new Uint8Array(await blob.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); });
  fs.writeFileSync(`public/previews/${id}.webp`, Buffer.from(s, 'base64')); console.log(id, (s.length * 0.75 / 1024) | 0, 'KB');
}
await b.close();
