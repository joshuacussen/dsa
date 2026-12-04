/* Cache busting for a site with no build step.

   GitHub Pages lets browsers cache every file for about ten minutes. After a deploy, a visitor
   can therefore get the new index.html but old scripts and styles, and the page breaks.

   This script gives every JavaScript module, and the stylesheet, a version taken from a hash of
   its own contents. The versions go in index.html:

     - an import map, so that every `import` of a module loads `file.js?v=hash`
     - `?v=hash` on the stylesheet and on the entry script (import maps do not apply to those)

   A file's URL only changes when the file does, so unchanged files stay cached.

   Run `npm run stamp` after editing any file under js/ or css/. `npm test` fails if you forget.
   Browsers too old for import maps ignore the map and load the plain URLs, as before. */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY = 'js/main.js';
const STYLE = 'css/style.css';

const hash = (root, file) =>
  crypto.createHash('sha1').update(fs.readFileSync(path.join(root, file))).digest('hex').slice(0, 8);

function modules(root, dir = 'js') {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return modules(root, rel);
    return e.name.endsWith('.js') ? [rel] : [];
  }).sort();
}

/** Returns index.html with fresh versions in it. */
export function stamped(root = ROOT) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const imports = {};
  for (const f of modules(root)) {
    if (f !== ENTRY) imports[`./${f}`] = `./${f}?v=${hash(root, f)}`;
  }
  const map = `<script type="importmap">\n${JSON.stringify({ imports }, null, 2)}\n</script>`;

  const out = html
    .replace(/<script type="importmap">[\s\S]*?<\/script>/, () => map)
    .replace(/href="css\/style\.css[^"]*"/, `href="${STYLE}?v=${hash(root, STYLE)}"`)
    .replace(/src="js\/main\.js[^"]*"/, `src="${ENTRY}?v=${hash(root, ENTRY)}"`);

  for (const needle of ['type="importmap"', `${STYLE}?v=`, `${ENTRY}?v=`]) {
    if (!out.includes(needle)) throw new Error(`index.html is missing ${needle}`);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const next = stamped();
  const file = path.join(ROOT, 'index.html');
  if (process.argv.includes('--check')) {
    if (next !== fs.readFileSync(file, 'utf8')) {
      console.error('index.html is out of date. Run: npm run stamp');
      process.exit(1);
    }
  } else {
    fs.writeFileSync(file, next);
    console.log('index.html stamped.');
  }
}
