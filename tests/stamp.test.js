/* Cache busting: index.html must carry up-to-date versions (run `npm run stamp` to fix). */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { stamped } from '../tools/stamp.mjs';
import { ROOT_DIR } from './helpers.js';

test('index.html carries up-to-date file versions (run `npm run stamp` after editing js/ or css/)', () => {
  assert.equal(fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8'), stamped(),
    'index.html is out of date. Run: npm run stamp');
});

test('every module except the entry script is in the import map', () => {
  const html = stamped();
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const files = walk(path.join(ROOT_DIR, 'js')).map((f) => path.relative(ROOT_DIR, f).split(path.sep).join('/'))
    .filter((f) => f.endsWith('.js') && f !== 'js/main.js');
  assert.ok(files.length > 10);
  for (const f of files) assert.match(map['./' + f] || '', new RegExp(`^\\./${f.replace(/[.]/g, '\\.')}\\?v=[0-9a-f]{8}$`), f);
});

test('a file\'s version changes when its contents change, and only then', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stamp-'));
  fs.cpSync(ROOT_DIR, tmp, { recursive: true, filter: (s) => !/node_modules|\.git(\/|$)/.test(s) });
  const before = stamped(tmp);
  fs.appendFileSync(path.join(tmp, 'js/engine.js'), '\n// changed\n');
  const after = stamped(tmp);
  const diff = before.split('\n').filter((l, i) => l !== after.split('\n')[i]);
  assert.equal(diff.length, 1, `only the changed file's line differs: ${diff}`);
  assert.match(diff[0], /engine\.js/);
  fs.rmSync(tmp, { recursive: true, force: true });
});
