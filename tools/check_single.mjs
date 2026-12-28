import fs from 'node:fs';
import vm from 'node:vm';
const html = fs.readFileSync('eksport/Nocna-Poczta.html', 'utf8');
const start = html.indexOf('<script type="module">') + '<script type="module">'.length;
const end = html.lastIndexOf('</script>');
const js = html.slice(start, end);
fs.writeFileSync('/tmp/single_extracted.js', js);
const dist = fs.readFileSync('dist/assets/index-BrSRDcsP.js', 'utf8');
const noData = js.replace(/data:model\/gltf-binary;base64,[A-Za-z0-9+/=]+/g, 'data:model/gltf-binary;base64,AAAA');
fs.writeFileSync('/tmp/single_nodata.js', noData);

function check(name, code) {
  try {
    new vm.Script(code, { filename: name });
    console.log(name, 'OK', code.length);
  } catch (e) {
    console.log(name, 'ERR', e.message);
    const m = /:(\d+)\n/.exec(e.stack || '');
    console.log('stack head', (e.stack || '').slice(0, 300));
    // find line/col from stack frame
    const mm = (e.stack || '').match(/:(\d+):(\d+)/);
    if (mm) {
      const line = +mm[1], col = +mm[2];
      const lines = code.split('\n');
      const l = lines[line - 1] || '';
      console.log('at', line, col, 'lineLen', l.length);
      console.log('context:', l.slice(Math.max(0, col - 220), col + 220));
    }
  }
}
check('dist', dist);
check('extracted', js);
check('nodata', noData);
