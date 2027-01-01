import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('.');
const dist = path.join(root, 'dist-single');
const outDir = path.join(root, 'eksport');
fs.mkdirSync(outDir, { recursive: true });

let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

const cssHref = html.match(/<link rel="stylesheet"[^>]*href="([^"]+\.css)"/)?.[1];
const jsSrc = html.match(/<script type="module"[^>]*src="([^"]+\.js)"/)?.[1];
if (!cssHref || !jsSrc) throw new Error('build assets not found');

let css = fs.readFileSync(path.join(dist, cssHref), 'utf8');
css = css.replace(/url\((["']?)(?:\.\.?\/|\/)*fonts\/([^"')]+)\1\)/g, (_m, _q, file) => {
  const buf = fs.readFileSync(path.join(dist, 'fonts', file));
  return `url(data:font/woff2;base64,${buf.toString('base64')})`;
});
if (/url\((["']?)(?!data:)[^"')]*fonts\//.test(css)) throw new Error('unresolved font URL in CSS');

let js = fs.readFileSync(path.join(dist, jsSrc), 'utf8').replaceAll('import.meta.url', 'document.baseURI').replaceAll('import.meta.resolve', 'void 0'); // left by Vite around import(), with nothing to preload
// Wersja "bez serwera": plik musi działać po dwukliku z file://.
// Dlatego bundel wstrzykujemy jako ZWYKŁY skrypt (bez type="module") na końcu <body>:
// przeglądarki blokują zewnętrzne moduły z file:// (CORS), a inline module nie wszędzie działa.
const prev = Object.fromEntries(fs.readdirSync(path.join(dist, 'previews')).map((f) => [path.parse(f).name, `data:image/webp;base64,${fs.readFileSync(path.join(dist, 'previews', f)).toString('base64')}`]));
if (!js.includes('__PREV')) throw new Error('previews hook not found in bundle');
if (/^\s*(import|export)\s/m.test(js) || js.includes('import.meta')) {
  throw new Error('bundle zawiera składnię ESM — nie da się wstawić jako klasyczny skrypt');
}

// The bundle sits in a function: in a classic script its short names would otherwise be globals that a browser extension could overwrite.
const ppl = fs.existsSync(path.join(dist, 'people')) ? Object.fromEntries(fs.readdirSync(path.join(dist, 'people')).filter((f) => !f.endsWith('.txt')).map((f) => [f, fs.readFileSync(path.join(dist, 'people', f)).toString('base64')])) : {};

html = html
  .replace(/<link rel="preload"[^>]*>/g, '')
  .replace(/<link rel="stylesheet"[^>]*>/g, () => `<style>\n${css}\n</style>`)
  .replace(/<script type="module"[^>]*src="[^"]+\.js"[^>]*><\/script>/g, '')
  .replace(/<link rel="modulepreload"[^>]*>/g, '')
  .replace('</body>', () => `<!-- People: Microsoft Rocketbox\n${fs.readFileSync(path.join(dist, 'people', 'LICENSE.txt'), 'utf8')}-->\n<script>window.__PREV=${JSON.stringify(prev)};window.__PPL=${JSON.stringify(ppl)}</script>\n<script>\n(() => {${js.replace(/<\/script/g, '<\\/script')}\n})();\n</script>\n</body>`);

const out = path.join(outDir, 'PRL-Rally.html');
fs.writeFileSync(out, html);
// The same game that opens with the sound check on: engine and surroundings only, every other layer behind a switch.
fs.writeFileSync(path.join(outDir, 'PRL-Rally-proba-dzwieku.html'), html.replace('<script>window.__PREV=', () => '<script>window.SOUND_CHECK=1;window.__PREV='));
console.log(JSON.stringify({
  out,
  mb: +(fs.statSync(out).size / 1048576).toFixed(2),
  hasExternalScript: /<script[^>]+src=/.test(html),
  hasExternalCss: /<link[^>]+stylesheet/.test(html),
}));
