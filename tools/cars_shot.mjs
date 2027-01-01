// The picture of all cars for the README (docs/auta.jpg): node tools/cars_shot.mjs [url] — needs npm run dev
import puppeteer from 'puppeteer-core';
const url = process.argv[2] || 'http://127.0.0.1:5180/', b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], protocolTimeout: 120000 }), p = await b.newPage();
await p.setViewport({ width: 1600, height: 560 }); p.on('pageerror', (e) => console.log('BŁĄD', e.message)); await p.goto(`${url}carsview.html`, { waitUntil: 'load' });
await p.waitForFunction('window.done', { timeout: 50000 }); await p.screenshot({ path: process.argv[3] || 'docs/auta.jpg', type: 'jpeg', quality: 90 }); await b.close();
