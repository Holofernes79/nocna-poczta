import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('.');
const dist = path.join(root, 'dist');
const outDir = path.join(root, 'eksport');
fs.mkdirSync(outDir, { recursive: true });

let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

const cssHref = html.match(/<link rel="stylesheet"[^>]*href="([^"]+\.css)"/)?.[1];
const jsSrc = html.match(/<script type="module"[^>]*src="([^"]+\.js)"/)?.[1];
if (!cssHref || !jsSrc) throw new Error('build assets not found');

let css = fs.readFileSync(path.join(dist, cssHref), 'utf8');
css = css.replace(/url\((["']?)(?:\.\/)?\/?fonts\/([^"')]+)\1\)/g, (_m, _q, file) => {
  const buf = fs.readFileSync(path.join(dist, 'fonts', file));
  return `url(data:font/woff2;base64,${buf.toString('base64')})`;
});
if (/url\((["']?)(?:\.\/)?\/?fonts\//.test(css)) throw new Error('unresolved font URL in CSS');

let js = fs.readFileSync(path.join(dist, jsSrc), 'utf8');
// Wersja "bez serwera": plik musi działać po dwukliku z file://.
// Dlatego bundel wstrzykujemy jako ZWYKŁY skrypt (bez type="module") na końcu <body>:
// przeglądarki blokują zewnętrzne moduły z file:// (CORS), a inline module nie wszędzie działa.
const glb = fs.readFileSync(path.join(dist, 'models', 'fiat125p_kombi.glb'));
const glbData = `data:model/gltf-binary;base64,${glb.toString('base64')}`;
const before = js.length;
js = js.replace(/(["'`])(?:\.\/)?\/?models\/fiat125p_kombi\.glb\1/g, JSON.stringify(glbData));
if (js.length === before) throw new Error('GLB URL not found in bundle');
if (/^\s*(import|export)\s/m.test(js) || js.includes('import.meta')) {
  throw new Error('bundle zawiera składnię ESM — nie da się wstawić jako klasyczny skrypt');
}

html = html
  .replace(/<link rel="preload"[^>]*>/g, '')
  .replace(/<link rel="stylesheet"[^>]*>/g, () => `<style>\n${css}\n</style>`)
  .replace(/<script type="module"[^>]*src="[^"]+\.js"[^>]*><\/script>/g, '')
  .replace(/<link rel="modulepreload"[^>]*>/g, '')
  .replace('</body>', () => `<script>\n${js}\n</script>\n</body>`);

const out = path.join(outDir, 'Nocna-Poczta.html');
fs.writeFileSync(out, html);
console.log(JSON.stringify({
  out,
  mb: +(fs.statSync(out).size / 1048576).toFixed(2),
  glbMB: +(glb.length / 1048576).toFixed(2),
  hasDataGlb: html.includes('data:model/gltf-binary;base64,'),
  hasExternalScript: /<script[^>]+src=/.test(html),
  hasExternalCss: /<link[^>]+stylesheet/.test(html),
}));
