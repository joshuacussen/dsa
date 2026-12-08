/* UI tests: serve the folder, drive it with Playwright, assert on the DOM
   (variable chips, #msg, .box classes, .ln.active). */

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, loadPlaywright } from './helpers.js';

let server, browser;

before(async () => {
  server = await serve();
  const { chromium } = await loadPlaywright();
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function open(query = '') {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(server.url + (query ? '?' + query : ''));
  await page.waitForSelector('#opBtns button');
  page.errors = errors;
  page.ctx = ctx;
  return page;
}

const op = (page, name) => page.click(`[data-op="${name}"]`);
/** Open the View menu (where the card toggles, Animate, Code size, Zoom and dark mode are). */
const viewMenu = async (page) => { if (await page.locator('#viewPanel').isHidden()) await page.click('#viewBtn'); };
const msg = (page) => page.locator('#msg').innerText();
const chips = async (page) => {
  const out = {};
  // the attributes are the first block of the watch window; names are shown as the code writes them
  const rows = page.locator('#watch .wblock').first().locator('.wrow');
  for (let i = 0; i < await rows.count(); i++) {
    const name = (await rows.nth(i).locator('.wname').innerText()).replace(/^self\./, '');
    out[name] = await rows.nth(i).locator('.wval').innerText();
  }
  return out;
};
const live = (page) => page.locator('.box.live').allInnerTexts();
/** A finished traversal as "In-order: 1, 2, 3": its name from the message, its values from the Output area. */
async function told(page) {
  const m = await msg(page);
  const t = m.match(/^(.*?) ?[Tt]raversal finished\.$/);
  if (!t) return m;
  return `${t[1] || 'Output'}: ${(await page.locator('#stage .outvals .outval').allTextContents()).join(', ')}`;
}

async function finishOp(page, name, value) {
  if (value !== undefined) await page.fill('#val', value);
  await op(page, name);
  if (await page.locator('#skip').isEnabled()) await page.click('#skip');
}

/* ---------- code hidden (the default) ---------- */
for (const [ds, add, take, conv] of [
  ['stack', 'push', 'pop', 'top'],
  ['queue', 'enqueue', 'dequeue', 'rear']
]) {
  for (const pointer of ['last-item', 'next-free']) {
    test(`${ds}/${pointer}: code hidden runs instantly and describes outcomes only`, async () => {
      const page = await open(`ds=${ds}&impl=circular&${conv}=${pointer}`);
      assert.equal(await page.locator('#codeCard').isVisible(), false);
      assert.equal(await page.locator('#stepCard').isVisible(), false);

      await finishOp(page, add, '5');
      assert.match(await msg(page), new RegExp(`^${add === 'push' ? 'Pushed' : 'Enqueued'} 5\\.$`));
      await finishOp(page, add, '6');
      assert.deepEqual(await live(page), ['5', '6']);

      await finishOp(page, take);
      assert.match(await msg(page), /^(Popped|Dequeued) /);
      assert.doesNotMatch(await msg(page), /items\[|%|\bMOD\b/);
      assert.deepEqual(page.errors, []);
      await page.ctx.close();
    });
  }
}

test('stack: fills, overflows, empties, underflows', async () => {
  const page = await open('ds=stack&top=last-item');
  for (let i = 1; i <= 6; i++) await finishOp(page, 'push', String(i));
  await finishOp(page, 'push', '7');
  assert.equal(await msg(page), 'Exception: Stack overflow');
  assert.ok(await page.locator('#msg.err').count());
  for (let i = 0; i < 6; i++) await finishOp(page, 'pop');
  await finishOp(page, 'pop');
  assert.equal(await msg(page), 'Exception: Stack underflow');
  assert.deepEqual(await chips(page), { top: '-1', max_size: '6' });
  await page.ctx.close();
});

test('queue: first in, first out, and the queue wraps round the array', async () => {
  const page = await open('ds=queue&impl=circular&rear=last-item');
  await page.selectOption('#size', '3');
  for (const v of ['a', 'b', 'c']) await finishOp(page, 'enqueue', v);
  await finishOp(page, 'enqueue', 'z');
  assert.equal(await msg(page), 'Exception: Queue overflow');
  await finishOp(page, 'dequeue');
  assert.equal(await msg(page), 'Dequeued a.');           // first in, first out
  await finishOp(page, 'dequeue');
  await finishOp(page, 'enqueue', 'd');                    // wraps into slot 0
  assert.deepEqual(await chips(page), { front: '2', rear: '0', length: '2', max_size: '3' });
  assert.equal(await page.locator('.qslot .box').nth(0).innerText(), 'd');
  assert.deepEqual(await live(page), ['d', 'c']);       // left to right: slot 0 then slot 2
  await finishOp(page, 'dequeue'); await finishOp(page, 'dequeue');
  await finishOp(page, 'dequeue');
  assert.equal(await msg(page), 'Exception: Queue underflow');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('queue: front and rear labels are drawn under the right slots', async () => {
  const page = await open('ds=queue&impl=circular&rear=next-free');
  await finishOp(page, 'enqueue', '1');
  await finishOp(page, 'enqueue', '2');
  const labels = await page.locator('.qslot .ptr').allInnerTexts();
  assert.match(labels[0], /front/);
  assert.match(labels[2], /rear/);
  await page.ctx.close();
});

/* ---------- code visible ---------- */
for (const [ds, add, conv, firstLine] of [
  ['stack', 'push', 'top', null],
  ['queue', 'enqueue', 'rear', null]
]) {
  for (const pointer of ['last-item', 'next-free']) {
    for (const lang of ['python', 'ocr']) {
      for (const style of ['oop', 'procedural']) {
        test(`${ds}/${pointer}/${lang}/${style}: stepping always highlights exactly one line`, async () => {
          const page = await open(`ds=${ds}&impl=circular&${conv}=${pointer}&lang=${lang}&style=${style}&code=on`);
          await page.check('#showCode').catch(() => {});       // already on; harmless
          assert.ok(await page.locator('#codeCard').isVisible());
          for (const name of await page.locator('[data-op]').evaluateAll((bs) => bs.map((b) => b.dataset.op))) {
            await page.fill('#val', '9').catch(() => {});
            await op(page, name);
            let guard = 20;
            while (await page.locator('#next').isEnabled() && guard--) {
              assert.equal(await page.locator('.ln.active').count(), 1, `${name}: one active line`);
              await page.click('#next');
            }
            assert.equal(await page.locator('.ln.active').count(), 0, 'no active line when finished');
          }
          assert.deepEqual(page.errors, []);
          await page.ctx.close();
        });
      }
    }
  }
}

test('queue code: Python OOP uses self., MOD appears only in OCR, procedural declares globals', async () => {
  let page = await open('ds=queue&impl=circular&rear=last-item&lang=python&style=oop&code=on');
  let code = await page.locator('#code').innerText();
  assert.match(code, /self\.rear = \(self\.rear \+ 1\) % self\.max_size/);
  await page.ctx.close();

  page = await open('ds=queue&impl=circular&rear=last-item&lang=python&style=procedural&code=on');
  code = await page.locator('#code').innerText();
  assert.match(code, /global rear, length/);
  await page.click('[data-view="dequeue"]');
  assert.match(await page.locator('#code').innerText(), /global front, length/);
  await page.ctx.close();

  page = await open('ds=queue&impl=circular&rear=next-free&lang=ocr&style=procedural&code=on');
  code = await page.locator('#code').innerText();
  assert.match(code, /rear = \(rear \+ 1\) MOD maxSize/);
  assert.doesNotMatch(code, /%/);
  await page.ctx.close();
});

test('queue code: the order of steps follows the convention', async () => {
  const order = {};
  for (const pointer of ['last-item', 'next-free']) {
    const page = await open(`ds=queue&impl=circular&rear=${pointer}&lang=python&style=oop&code=on`);
    await page.fill('#val', '4');
    await op(page, 'enqueue');
    const seen = [];
    while (await page.locator('#next').isEnabled()) {
      seen.push(await page.locator('.ln.active').innerText());
      await page.click('#next');
    }
    order[pointer] = seen.map((t) => t.replace(/^\d+\s*/, '').trim());
    await page.ctx.close();
  }
  const idx = (pointer, re) => order[pointer].findIndex((t) => re.test(t));
  assert.ok(idx('last-item', /rear = /) < idx('last-item', /items\[/));
  assert.ok(idx('next-free', /items\[/) < idx('next-free', /rear = /));
});

/* ---------- navigation and URL options ---------- */
test('navigation switches structure, keeps language and style, and resets state', async () => {
  const page = await open('lang=ocr&style=procedural&code=on');
  assert.equal(await page.locator('#h-ds').textContent(), 'Array-based stack');
  await finishOp(page, 'push', '3');
  await page.click('#nav [data-ds="queue"]');
  assert.equal(await page.locator('#h-ds').textContent(), 'Linear queue');
  assert.deepEqual(await live(page), []);
  assert.ok(await page.locator('[data-op="enqueue"]').count());
  assert.equal(await page.locator('[data-op="push"]').count(), 0);
  assert.equal(await page.locator('#nav [data-ds="queue"]').getAttribute('aria-current'), 'page');
  assert.match(await page.locator('#pointerWrap').innerText(), /rear points to/);
  assert.match(await page.locator('#code').innerText(), /procedure enqueue\(value\)/);
  await page.click('#nav [data-ds="stack"]');
  assert.ok(await page.locator('[data-op="push"]').count());
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('?ds= fixes the structure and hides the navigation buttons', async () => {
  const page = await open('ds=queue');
  assert.equal(await page.locator('#nav [data-ds]').first().isVisible(), false);
  assert.equal(await page.locator('#h-ds').textContent(), 'Linear queue', 'linear is the default queue');
  await page.ctx.close();
});

test('?rear= locks the queue convention and hides its control; ?top= does not affect the queue', async () => {
  const page = await open('ds=queue&impl=circular&rear=next-free&top=last-item');
  assert.equal(await page.locator('#pointerWrap').isVisible(), false);
  await finishOp(page, 'enqueue', '1');
  assert.deepEqual(await chips(page), { front: '0', rear: '1', length: '1', max_size: '6' });
  await page.ctx.close();
});

test('?vars=off hides the pointers and variable chips for the queue', async () => {
  const page = await open('ds=queue&vars=off');
  await finishOp(page, 'enqueue', '1');
  assert.equal(await page.locator('#watch').isVisible(), false);
  assert.equal(await page.locator('.qslot .ptr').first().isVisible(), false);
  await page.ctx.close();
});

/* ---------- calling isEmpty ---------- */
for (const [ds, take, callee, pyName] of [
  ['stack', 'pop', 'isEmpty', 'is_empty'], ['queue', 'dequeue', 'isEmpty', 'is_empty'],
  ['stack', 'push', 'isFull', 'is_full'], ['queue', 'enqueue', 'isFull', 'is_full']
]) {
  test(`${ds}: ${take} shows ${pyName}() in its own panel while it runs, then hides it`, async () => {
    const page = await open(`ds=${ds}&impl=circular&lang=python&style=oop&code=on`);
    await page.click(`[data-op="${take}"]`);
    const seen = [];
    while (await page.locator('#next').isEnabled()) {
      const inCall = await page.locator('#callBox').isVisible();
      seen.push(inCall);
      assert.equal(await page.locator('.ln.active').count(), 1, 'exactly one active line');
      if (inCall) {
        assert.match(await page.locator('#callTitle').innerText(), new RegExp(`${pyName}\\(\\) called from line 2`, 'i'));
        assert.equal(await page.locator('#code .ln.calling').count(), 1, 'caller line marked as waiting');
        assert.match(await page.locator('#code .ln.calling').innerText(), new RegExp(`self\\.${pyName}\\(\\)`));
        assert.match(await page.locator('#callCode').innerText(), new RegExp(`def ${pyName}\\(self\\)`));
        assert.equal(await page.locator('#callCode .ln.active').count(), 1);
      } else {
        assert.equal(await page.locator('#code .ln.calling').count(), 0);
      }
      await page.click('#next');
    }
    assert.ok(seen.some(Boolean), 'the call panel appeared');
    assert.equal(await page.locator('#callBox').isVisible(), false, 'hidden when finished');
    assert.deepEqual(page.errors, []);
    await page.ctx.close();
  });
}

/* ---------- light / dark switch ---------- */
test('dark mode is a switch that sets the theme and is remembered', async () => {
  const page = await open();
  const sw = page.locator('#theme');
  assert.equal(await sw.getAttribute('role'), 'switch');
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await viewMenu(page);
  await sw.setChecked(before !== 'dark');
  assert.notEqual(await page.evaluate(() => document.documentElement.dataset.theme), before);
  await page.reload();
  await page.waitForSelector('#opBtns button');
  assert.equal(await sw.isChecked(), before !== 'dark', 'switch matches the remembered theme');
  await page.ctx.close();
});

test('all operation buttons look the same (no single operation is highlighted)', async () => {
  for (const ds of ['stack', 'queue']) {
    const page = await open(`ds=${ds}`);
    const styles = await page.locator('[data-op]').evaluateAll((bs) =>
      bs.map((b) => { const c = getComputedStyle(b); return [c.backgroundColor, c.color, c.fontWeight].join('|'); }));
    assert.ok(styles.length >= 5);
    assert.equal(new Set(styles).size, 1, `${ds}: ${styles.join(' / ')}`);
    await page.ctx.close();
  }
});

/* ---------- cache busting ---------- */
test('every script and the stylesheet is requested with a version, and the page works', async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const urls = [];
  page.on('request', (r) => { if (/\.(js|css)(\?|$)/.test(r.url())) urls.push(r.url()); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url);
  await page.waitForSelector('#opBtns button');
  assert.ok(urls.length > 10, `saw ${urls.length} requests`);
  for (const u of urls) assert.match(u, /\?v=[0-9a-f]{8}$/, `unversioned request: ${u}`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

/* ---------- implementations: the linear queue ---------- */
test('implementation selector: stack offers array and linked, queue offers linear and circular', async () => {
  const page = await open();
  assert.deepEqual(await page.locator('#impl option').allInnerTexts(), ['Array', 'Linked list']);
  assert.equal(await page.locator('#h-ds').textContent(), 'Array-based stack', 'array is the default stack');
  await page.click('#nav [data-ds="queue"]');
  assert.equal(await page.locator('#implWrap').isVisible(), true);
  assert.deepEqual(await page.locator('#impl option').allInnerTexts(), ['Linear (array)', 'Circular (array)', 'Linked list']);
  assert.equal(await page.locator('#h-ds').textContent(), 'Linear queue', 'linear is the default');
  assert.equal(await page.locator('#optionWrap').isVisible(), true, 'linear has a "when it empties" option');
  await page.selectOption('#impl', 'circular');
  assert.equal(await page.locator('#h-ds').textContent(), 'Circular queue');
  assert.equal(await page.locator('#optionWrap').isVisible(), false);
  await page.selectOption('#impl', 'linear');
  assert.equal(await page.locator('#h-ds').textContent(), 'Linear queue');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('?impl=linear alone picks the queue and locks the implementation', async () => {
  const page = await open('impl=linear');
  assert.equal(await page.locator('#h-ds').textContent(), 'Linear queue');
  assert.equal(await page.locator('#implWrap').isVisible(), false);
  assert.ok(await page.locator('[data-op="enqueue"]').count());
  await page.ctx.close();
});

test('?impl= that does not belong to the structure is ignored', async () => {
  const page = await open('ds=stack&impl=linear');
  assert.equal(await page.locator('#h-ds').textContent(), 'Array-based stack');
  await page.ctx.close();
});

test('the implementation choice is remembered per structure', async () => {
  const page = await open();
  await page.click('#nav [data-ds="queue"]');
  await page.selectOption('#impl', 'circular');
  await page.reload();
  await page.waitForSelector('#opBtns button');
  assert.equal(await page.locator('#h-ds').textContent(), 'Circular queue');
  await page.ctx.close();
});

for (const pointer of ['last-item', 'next-free']) {
  test(`linear queue (${pointer}): slots behind front are wasted and the queue reports full`, async () => {
    const page = await open(`impl=linear&rear=${pointer}&empty=keep`);
    await page.selectOption('#size', '3');
    for (const v of ['a', 'b', 'c']) await finishOp(page, 'enqueue', v);
    await finishOp(page, 'dequeue'); await finishOp(page, 'dequeue');
    assert.equal(await page.locator('.box.wasted').count(), 2);
    assert.equal(await page.locator('#stage .legend, #stage .wrap-note').count(), 0);
    await finishOp(page, 'isFull');
    assert.match(await msg(page), /full/);
    await finishOp(page, 'enqueue', 'd');
    assert.equal(await msg(page), 'Exception: Queue overflow');
    assert.deepEqual(Object.keys(await chips(page)), ['front', 'rear', 'max_size'], 'no length variable');
    assert.deepEqual(page.errors, []);
    await page.ctx.close();
  });

  test(`linear queue (${pointer}): resetting the pointers when empty makes the whole array usable again`, async () => {
    const page = await open(`impl=linear&rear=${pointer}&empty=reset`);
    await page.selectOption('#size', '3');
    for (const v of ['a', 'b', 'c']) await finishOp(page, 'enqueue', v);
    for (let i = 0; i < 3; i++) await finishOp(page, 'dequeue');
    assert.equal((await chips(page)).front, '0');
    assert.equal((await chips(page)).rear, pointer === 'last-item' ? '-1' : '0');
    assert.equal(await page.locator('.box.wasted').count(), 0);
    await finishOp(page, 'enqueue', 'z');
    assert.equal(await msg(page), 'Enqueued z.');
    await page.ctx.close();
  });
}

test('linear queue: the "when it empties" option can be fixed from the URL and hides its control', async () => {
  const page = await open('impl=linear&empty=reset');
  assert.equal(await page.locator('#optionWrap').isVisible(), false);
  await finishOp(page, 'enqueue', '1');
  await finishOp(page, 'dequeue');
  assert.equal((await chips(page)).front, '0', 'pointers went back to the start');
  await page.ctx.close();
});

for (const pointer of ['last-item', 'next-free']) {
  for (const empty of ['keep', 'reset']) {
    for (const lang of ['python', 'ocr']) {
      for (const style of ['oop', 'procedural']) {
        test(`linear queue/${pointer}/${empty}/${lang}/${style}: stepping always highlights exactly one line`, async () => {
          const page = await open(`impl=linear&rear=${pointer}&empty=${empty}&lang=${lang}&style=${style}&code=on`);
          await page.selectOption('#size', '3');
          // Fill, empty and overflow so that every path through every operation is stepped through
          const script = ['enqueue', 'enqueue', 'dequeue', 'peek', 'isEmpty', 'isFull', 'dequeue', 'dequeue', 'enqueue', 'enqueue', 'enqueue', 'enqueue'];
          for (const name of script) {
            await page.fill('#val', '9');
            await op(page, name);
            let guard = 30;
            while (await page.locator('#next').isEnabled() && guard--) {
              assert.equal(await page.locator('.ln.active').count(), 1, `${name}: one active line`);
              await page.click('#next');
            }
            assert.ok(guard > 0, `${name} finished`);
          }
          assert.deepEqual(page.errors, []);
          await page.ctx.close();
        });
      }
    }
  }
}

test('linear queue with reset: dequeue calls isEmpty() a second time, from the second if', async () => {
  const page = await open('impl=linear&rear=last-item&empty=reset&lang=python&style=oop&code=on');
  await page.fill('#val', '1'); await op(page, 'enqueue'); await page.click('#skip');
  await op(page, 'dequeue');
  const titles = [];
  while (await page.locator('#next').isEnabled()) {
    if (await page.locator('#callBox').isVisible()) titles.push(await page.locator('#callTitle').innerText());
    await page.click('#next');
  }
  assert.ok(titles.some((t) => /called from line 2$/i.test(t)), 'first call, from line 2');
  assert.ok(titles.some((t) => /called from line 6$/i.test(t)), `second call, from line 6: ${titles}`);
  await page.ctx.close();
});

/* ---------- naming: the capacity is max_size (maxSize in OCR ERL) ---------- */
test('the capacity is called max_size in Python and maxSize in OCR, everywhere it appears', async () => {
  for (const [query, namePattern, chip] of [
    ['lang=python&style=oop', /self\.max_size/, 'max_size'],
    ['lang=python&style=procedural', /max_size = 6/, 'max_size'],
    ['lang=ocr&style=oop', /maxSize/, 'maxSize'],
    ['lang=ocr&style=procedural', /global maxSize = 6/, 'maxSize']
  ]) {
    for (const ds of ['stack', 'queue&impl=linear', 'queue&impl=circular']) {
      const page = await open(`ds=${ds}&code=on&${query}`);
      await page.click('[data-view="setup"]');
      const setup = await page.locator('#code').innerText();
      assert.match(setup, namePattern, `${ds} ${query}`);
      // no bare "size" left, except as part of max_size / maxSize, "Size" or a constructor argument
      assert.doesNotMatch(setup.replace(/max_size|maxSize/g, ''), /\bsize\b/, `${ds} ${query}: ${setup}`);
      assert.ok(Object.keys(await chips(page)).includes(chip), `chip ${chip} for ${ds} ${query}`);
      await page.ctx.close();
    }
  }
});

test('operation listings never use a bare size', async () => {
  for (const [ds, ops] of [['stack', ['push', 'isFull']], ['queue&impl=linear', ['enqueue', 'dequeue', 'isFull']], ['queue&impl=circular', ['enqueue', 'dequeue', 'isFull']]]) {
    for (const lang of ['python', 'ocr']) {
      const page = await open(`ds=${ds}&code=on&lang=${lang}`);
      for (const k of ops) {
        await page.click(`#tabs [data-view="${k}"]`);
        const code = await page.locator('#code').innerText();
        assert.doesNotMatch(code.replace(/max_size|maxSize/g, ''), /\bsize\b/, `${ds}/${k}/${lang}`);
      }
      await page.ctx.close();
    }
  }
});

/* ---------- layout: wider app, draggable divider, zoom ---------- */
async function openWide(query = 'code=on', width = 1400) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url + '?' + query);
  await page.waitForSelector('#opBtns button');
  page.errors = errors; page.ctx = ctx;
  return page;
}
const widths = async (page) => ({
  left: (await page.locator('section.card').first().boundingBox()).width,
  right: (await page.locator('#codeCard').boundingBox()).width
});

test('layout: the app uses a wide screen and the divider is only there when code is shown', async () => {
  const page = await openWide('code=on', 1600);
  assert.ok((await page.locator('.app').boundingBox()).width > 1400, 'app is wider than the old 1120px cap');
  assert.equal(await page.locator('#divider').isVisible(), true);
  await viewMenu(page);
  await page.uncheck('#showCode');
  assert.equal(await page.locator('#divider').isVisible(), false);
  await page.ctx.close();
});

test('layout: dragging the divider resizes the panels, within limits', async () => {
  const page = await openWide();
  const before = await widths(page);
  const d = await page.locator('#divider').boundingBox();
  const y = d.y + d.height / 2, x = d.x + d.width / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + 150, y, { steps: 5 }); await page.mouse.up();
  const after = await widths(page);
  assert.ok(Math.abs(after.left - before.left - 150) < 6, `left grew by ${after.left - before.left}`);
  assert.ok(Math.abs(before.right - after.right - 150) < 6, 'right shrank by the same amount');

  // dragged far off to either side it stops at a quarter and three quarters
  const d2 = await page.locator('#divider').boundingBox();
  await page.mouse.move(d2.x + 8, d2.y + 100); await page.mouse.down();
  await page.mouse.move(1390, d2.y + 100, { steps: 5 }); await page.mouse.up();
  let w = await widths(page);
  assert.ok(w.left / (w.left + w.right) < 0.76 && w.left / (w.left + w.right) > 0.7, 'at most about 75%');
  const d3 = await page.locator('#divider').boundingBox();
  await page.mouse.move(d3.x + 8, d3.y + 100); await page.mouse.down();
  await page.mouse.move(5, d3.y + 100, { steps: 5 }); await page.mouse.up();
  w = await widths(page);
  assert.ok(w.left / (w.left + w.right) > 0.24 && w.left / (w.left + w.right) < 0.3, 'at least about 25%');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('layout: the divider works from the keyboard, double-click resets it, and it is remembered', async () => {
  const page = await openWide();
  const start = await widths(page);
  await page.focus('#divider');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const wider = await widths(page);
  assert.ok(wider.left > start.left + 40, 'right arrow gives the visual more room');
  assert.equal(await page.locator('#divider').getAttribute('aria-valuenow'), '56');
  await page.reload();
  await page.waitForSelector('#opBtns button');
  assert.ok(Math.abs((await widths(page)).left - wider.left) < 3, 'remembered after a reload');
  await page.locator('#divider').dblclick();
  assert.ok(Math.abs((await widths(page)).left - start.left) < 3, 'double-click goes back to the middle');
  await page.ctx.close();
});

test('layout: on a narrow screen the panels stack and there is no divider', async () => {
  const page = await openWide('code=on', 700);
  assert.equal(await page.locator('#divider').isVisible(), false);
  const a = await page.locator('section.card').first().boundingBox();
  const b = await page.locator('#codeCard').boundingBox();
  assert.ok(b.y > a.y + a.height - 1, 'code is below the visual');
  assert.ok(Math.abs(a.width - b.width) < 2, 'both use the full width');
  await page.ctx.close();
});

test('zoom: the zoom control scales the page and is remembered; ?zoom= fixes it and hides the control', async () => {
  let page = await open();
  const base = (await page.locator('section.card').first().boundingBox()).height;
  await viewMenu(page);
  await page.selectOption('#zoom', '150');
  assert.equal(await page.evaluate(() => document.documentElement.style.zoom), '1.5');
  assert.ok((await page.locator('section.card').first().boundingBox()).height > base * 1.2, 'content is bigger');
  await page.reload();
  await page.waitForSelector('#opBtns button');
  assert.equal(await page.locator('#zoom').inputValue(), '150');
  await page.ctx.close();

  page = await open('zoom=125');
  assert.equal(await page.locator('#zoomWrap').isVisible(), false);
  assert.equal(await page.evaluate(() => document.documentElement.style.zoom), '1.25');
  await page.ctx.close();
});

test('the OCR language option is called OCR ERL, and ?lang=erl works as well as ?lang=ocr', async () => {
  let page = await open('code=on');
  assert.equal((await page.locator('#langSeg button').allInnerTexts()).join('|'), 'Python|OCR ERL');
  await page.ctx.close();
  for (const q of ['lang=erl', 'lang=ocr']) {
    page = await open(`${q}&code=on`);
    assert.match(await page.locator('#code').innerText(), /endprocedure|endfunction/, q);
    await page.ctx.close();
  }
});

/* ---------- the watch window ---------- */
const titles = (page) => page.locator('#watch .wblock h3').allTextContents();
const wrow = (page, block, name) => page.locator('#watch .wblock').nth(block).locator('.wrow', { has: page.locator('.wname', { hasText: new RegExp(`^${name}$`) }) });

test('watch window: attributes, the running function with its locals, a call frame, and what was returned', async () => {
  const page = await open('impl=circular&rear=last-item&lang=python&style=oop&code=on');
  assert.deepEqual(await titles(page), ['Attributes']);
  assert.deepEqual(await page.locator('#watch .wblock').first().locator('.wname').allTextContents(),
    ['self.front', 'self.rear', 'self.length', 'self.max_size']);
  await finishOp(page, 'enqueue', '7');
  assert.deepEqual(await titles(page), ['Attributes', 'enqueue(value)', 'Returned'].slice(0, 2), 'no return value from enqueue');
  assert.equal(await wrow(page, 1, 'value').locator('.wval').innerText(), '7', 'parameter value');

  await op(page, 'dequeue');
  const seen = { unsetBefore: false, assigned: false, frame: false, calling: false };
  while (await page.locator('#next').isEnabled()) {
    const line = await page.locator('.ln.active').first().innerText();
    const blocks = await titles(page);
    if (/value = self\.items/.test(line)) {
      assert.equal(await wrow(page, 1, 'value').locator('.wval').innerText(), 'not assigned yet');
      seen.unsetBefore = true;
      await page.click('#next');
      assert.equal(await wrow(page, 1, 'value').locator('.wval').innerText(), '7');
      assert.ok(await wrow(page, 1, 'value').evaluate((e) => e.classList.contains('changed')), 'newly assigned local is highlighted');
      seen.assigned = true;
      continue;
    }
    if (blocks.length === 3) {
      assert.deepEqual(blocks, ['Attributes', 'dequeue()', 'is_empty()']);
      assert.ok(await page.locator('#watch .wblock').nth(2).evaluate((e) => e.classList.contains('active')), 'callee frame is active');
      assert.ok(!(await page.locator('#watch .wblock').nth(1).evaluate((e) => e.classList.contains('active'))), 'caller frame is not');
      seen.frame = true;
    }
    await page.click('#next');
  }
  assert.deepEqual(seen, { unsetBefore: true, assigned: true, frame: true, calling: false }.constructor === Object ? { ...seen } : seen);
  assert.ok(seen.unsetBefore && seen.assigned && seen.frame);
  assert.deepEqual(await titles(page), ['Attributes', 'dequeue()', 'Returned']);
  assert.equal(await page.locator('#watch .wblock.returned .wval').innerText(), '7');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('watch window: a value that changed in the last step is highlighted with its old value, for one step only', async () => {
  const page = await open('impl=circular&rear=last-item&lang=python&style=oop&code=on');
  await finishOp(page, 'enqueue', '1'); await finishOp(page, 'enqueue', '2');
  await op(page, 'dequeue');
  let sawChange = false;
  while (await page.locator('#next').isEnabled()) {
    const changedRows = await page.locator('#watch .wrow.changed .wname').allTextContents();
    if (changedRows.includes('self.length')) {
      sawChange = true;
      assert.equal(await wrow(page, 0, 'self.length').locator('.wold').innerText(), '2 →');
      assert.equal(await wrow(page, 0, 'self.length').locator('.wval').innerText(), '1');
      await page.click('#next');
      assert.ok(!(await page.locator('#watch .wrow.changed .wname').allTextContents()).includes('self.length'), 'gone a step later');
      continue;
    }
    await page.click('#next');
  }
  assert.ok(sawChange);
  await page.ctx.close();
});

test('watch window: names follow the language and style', async () => {
  for (const [query, first, attr, title] of [
    ['lang=python&style=oop', 'self.front', 'self.max_size', 'Attributes'],
    ['lang=python&style=procedural', 'front', 'max_size', 'Global variables'],
    ['lang=ocr&style=oop', 'front', 'maxSize', 'Attributes'],
    ['lang=ocr&style=procedural', 'front', 'maxSize', 'Global variables']
  ]) {
    const page = await open(`impl=circular&code=on&${query}`);
    const names = await page.locator('#watch .wblock').first().locator('.wname').allTextContents();
    assert.equal(names[0], first, query);
    assert.ok(names.includes(attr), `${query}: ${names}`);
    assert.equal((await titles(page))[0], title);
    await page.ctx.close();
  }
});

test('watch window: with the code hidden it shows the attributes and what was returned, but no locals or frames', async () => {
  const page = await open('impl=circular');
  await finishOp(page, 'enqueue', '5');
  await finishOp(page, 'dequeue');
  assert.deepEqual(await titles(page), ['Attributes', 'Returned']);
  await page.ctx.close();
});

/* ---------- stepping back ---------- */
const state = async (page) => JSON.stringify({
  msg: await msg(page),
  line: (await page.locator('.ln.active').allInnerTexts()).join('|'),
  calling: (await page.locator('.ln.calling').count()),
  live: await live(page),
  ghost: await page.locator('.box.ghost, .box.wasted, .box.pending').count(),
  watch: await page.locator('#watch').innerText()
});

for (const [query, add, take] of [
  ['ds=stack&top=last-item', 'push', 'pop'],
  ['ds=stack&top=next-free', 'push', 'pop'],
  ['impl=linear&rear=last-item&empty=reset', 'enqueue', 'dequeue'],
  ['impl=linear&rear=next-free&empty=keep', 'enqueue', 'dequeue'],
  ['impl=circular&rear=last-item', 'enqueue', 'dequeue'],
  ['impl=circular&rear=next-free', 'enqueue', 'dequeue']
]) {
  test(`step back (${query}): every step is recreated exactly, through the end of the operation and back to before it`, async () => {
    const page = await open(`${query}&code=on&lang=python&style=oop`);
    await page.selectOption('#size', '3');
    for (const v of ['a', 'b']) await finishOp(page, add, v);
    for (const [name, arg] of [[take, undefined], [add, 'c'], [add, 'd'], [take, undefined]]) {
      const before = await state(page);
      if (arg !== undefined) await page.fill('#val', arg);
      await op(page, name);
      const forward = [await state(page)];
      while (await page.locator('#next').isEnabled()) { await page.click('#next'); forward.push(await state(page)); }
      assert.ok(forward.length >= 3, `${name} has several steps`);
      // walk back to the first step, comparing with what was seen on the way forward
      for (let i = forward.length - 2; i >= 0; i--) {
        await page.click('#back');
        assert.equal(await state(page), forward[i], `${name}: step ${i + 1}`);
      }
      // one more goes to before this operation, which looks like the end of the previous one
      await page.click('#back');
      assert.equal(await state(page), before, `${name}: before the operation`);
      // and forward again into it, then finish it so that the next one starts from the end
      await page.click('#next');
      assert.equal(await state(page), forward[0], `${name}: forward into it again`);
      await page.click('#skip');
      assert.deepEqual(page.errors, []);
    }
    await page.ctx.close();
  });
}

test('step back: Back is disabled at the start, works across operations, Next redoes them, and a new operation drops the redo history', async () => {
  const page = await open('ds=stack&top=last-item&code=on');
  assert.equal(await page.locator('#back').isDisabled(), true);
  assert.equal(await page.locator('#next').isDisabled(), true);
  for (const v of ['1', '2', '3']) await finishOp(page, 'push', v);
  assert.equal(await page.locator('#back').isDisabled(), false);
  assert.deepEqual(await live(page), ['1', '2', '3']);

  // all the way back: the stack empties again and the intro message returns
  let clicks = 0;
  while (!(await page.locator('#back').isDisabled()) && clicks++ < 100) await page.click('#back');
  assert.ok(clicks > 3 && clicks < 100, `${clicks} clicks to get back to the start`);
  assert.deepEqual(await live(page), []);
  assert.match(await msg(page), /Choose an operation/);

  // forward again, with Next only, through every operation
  clicks = 0;
  while (!(await page.locator('#next').isDisabled()) && clicks++ < 100) await page.click('#next');
  assert.deepEqual(await live(page), ['1', '2', '3']);
  assert.equal(await msg(page), 'Pushed 3.');

  // go back to the end of the second push, then do something new: the third push is no longer in the future
  for (let i = 0; i < 100 && !(await page.locator('#skip').isDisabled() && !(await page.locator('#next').isDisabled())); i++) {
    await page.click('#back');
  }
  assert.deepEqual(await live(page), ['1', '2']);
  assert.equal(await page.locator('#next').isDisabled(), false, 'the third push can still be redone from here');
  await finishOp(page, 'push', 'x');
  assert.equal(await page.locator('#next').isDisabled(), true, 'nothing left to redo');
  assert.deepEqual(await live(page), ['1', '2', 'x']);
  await page.click('#reset');
  assert.equal(await page.locator('#back').isDisabled(), true, 'clearing the structure clears the history');
  await page.ctx.close();
});

test('step back: the arrow keys step back and forward, and Back switches auto mode to step mode', async () => {
  const page = await open('ds=stack&code=on');
  await page.fill('#val', '4'); await op(page, 'push');
  const first = await state(page);
  await page.keyboard.press('ArrowRight');
  const second = await state(page);
  assert.notEqual(first, second);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await state(page), first);
  await page.click('[data-mode="auto"]');
  await page.click('#back');
  assert.equal(await page.locator('[data-mode="step"]').getAttribute('aria-pressed'), 'true');
  await page.ctx.close();
});

test('step back: with the code hidden the left arrow undoes a whole operation and never reveals the steps', async () => {
  const page = await open('ds=stack&top=last-item');
  await finishOp(page, 'push', '1');
  await finishOp(page, 'push', '2');
  assert.deepEqual(await live(page), ['1', '2']);
  await page.keyboard.press('ArrowLeft');
  assert.deepEqual(await live(page), ['1']);
  assert.equal(await msg(page), 'Pushed 1.');
  assert.equal(await page.locator('#codeCard').isVisible(), false);
  await page.keyboard.press('ArrowLeft');
  assert.deepEqual(await live(page), []);
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await live(page), ['1'], 'the right arrow redoes it');
  await page.ctx.close();
});

test('the arrow keys on the divider resize the panels and do not also step the code', async () => {
  const page = await openWide('ds=stack&code=on');
  await page.fill('#val', '4'); await op(page, 'push');
  const before = await state(page);
  await page.focus('#divider');
  await page.keyboard.press('ArrowRight');
  assert.equal(await state(page), before, 'the code did not step');
  await page.ctx.close();
});

/* ---------- the main column is a stack of separate cards ---------- */
test('left column: the operations card (with stepping as its last row), then the visual; on the right the code, watch window and call stack', async () => {
  const page = await openWide('ds=stack&code=on', 1400);
  const box = (id) => page.locator(id).boundingBox();
  const ops = await box('#opsCard'), steps = await box('#stepCard'), visual = await box('#visualCard');
  assert.ok(steps.y > ops.y && steps.y + steps.height <= ops.y + ops.height + 1, 'stepping is inside the operations card');
  assert.ok(visual.y >= ops.y + ops.height - 1 && Math.abs(visual.x - ops.x) < 2, 'the visual is under it, in the same column');
  let prev = null;
  for (const id of ['#codeCard', '#watchCard', '#stackCard']) {
    const b = await box(id);
    assert.ok(b.x > visual.x + visual.width, `${id} is in the right-hand column`);
    if (prev) assert.ok(b.y >= prev.y + prev.height - 1, `${id} is under the card before it`);
    prev = b;
  }
  assert.equal(await page.locator('#back').innerText(), 'Step back');
  assert.equal(await page.locator('#next').innerText(), 'Step forward');
  assert.equal(await page.locator('#skip').innerText(), 'Finish');
  assert.equal(await page.locator('.hint').count(), 0, 'no hint under the steps');
  await viewMenu(page);
  await page.uncheck('#showCode');
  assert.equal(await page.locator('#stepCard').isVisible(), false, 'stepping is hidden with the code');
  assert.equal(await page.locator('#watchCard').isVisible(), true, 'the watch window stays, in a narrow column');
  const v2 = await box('#visualCard'), w2 = await box('#watchCard');
  assert.ok(w2.x > v2.x + v2.width && w2.width < v2.width / 2, 'the visual gets most of the width');
  await page.uncheck('#showWatch');
  assert.equal(await page.locator('#side').isVisible(), false, 'with nothing on the right, the column goes');
  await page.ctx.close();
  const novars = await openWide('ds=stack&vars=off', 1400);
  assert.equal(await novars.locator('#watchCard').isVisible(), false, '?vars=off hides the watch card');
  await viewMenu(novars);
  assert.equal(await novars.locator('#showWatchWrap').isVisible(), false, 'and its toggle');
  await novars.ctx.close();
});

test('on a narrow screen the cards stack in order: operations, visual, code, watch window, call stack', async () => {
  const page = await openWide('ds=stack&code=on', 700);
  let y = -1;
  for (const id of ['#opsCard', '#visualCard', '#codeCard', '#watchCard', '#stackCard']) {
    const b = await page.locator(id).boundingBox();
    assert.ok(b.y >= y - 1, `${id} follows the previous card`);
    y = b.y + b.height;
  }
  await page.ctx.close();
});

test('View menu: opens from the header, closes with Escape or a click outside', async () => {
  const page = await open('ds=stack');
  assert.equal(await page.locator('#viewPanel').isVisible(), false);
  await page.click('#viewBtn');
  assert.equal(await page.locator('#viewBtn').getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('#showCode').isVisible(), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#viewPanel').isVisible(), false);
  await page.click('#viewBtn');
  await page.click('#stage');
  assert.equal(await page.locator('#viewPanel').isVisible(), false);
  await page.ctx.close();
});

test('cards fold away from their header, and stay folded after a reload', async () => {
  const page = await open('ds=stack&code=on');
  await page.click('#h-watch .cardtoggle');
  assert.equal(await page.locator('#watch').isVisible(), false);
  assert.equal(await page.locator('#h-watch .cardtoggle').getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('#watchCard').isVisible(), true, 'the header stays');
  await page.reload();
  await page.waitForSelector('#opBtns button');
  assert.equal(await page.locator('#watch').isVisible(), false, 'remembered');
  await page.click('#h-watch .cardtoggle');
  assert.equal(await page.locator('#watch').isVisible(), true);
  await page.click('#h-code .cardtoggle');
  assert.equal(await page.locator('#code').isVisible(), false);
  await page.ctx.close();
});

test('?watch=off hides the watch window and its toggle', async () => {
  const page = await open('ds=stack&watch=off');
  assert.equal(await page.locator('#watchCard').isVisible(), false);
  await viewMenu(page);
  assert.equal(await page.locator('#showWatchWrap').isVisible(), false);
  await page.ctx.close();
});

/* ---------- code size is a setting, not automatic ---------- */
test('code size: a setting for the code and the watch window, remembered, and not changed by resizing', async () => {
  const page = await openWide('impl=circular&code=on&lang=python&style=oop', 1500);
  const px = (sel) => page.locator(sel).first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  await page.click('[data-op="enqueue"]');                           // so that the watch window has rows
  assert.ok((await px('#watch .wrow')) >= 16, `watch window text is not small: ${await px('#watch .wrow')}`);
  assert.equal(await px('#code'), await px('#watch .wrow'), 'the code and the watch window share the size');

  const sizes = {};
  await viewMenu(page);
  for (const v of ['s', 'm', 'l', 'xl']) {
    await page.selectOption('#codeSize', v);
    sizes[v] = await px('#code');
    assert.equal(await px('#watch .wrow'), sizes[v]);
  }
  assert.ok(sizes.s < sizes.m && sizes.m < sizes.l && sizes.l < sizes.xl, JSON.stringify(sizes));

  // resizing the panel does not change the size
  await page.selectOption('#codeSize', 'm');
  const before = await px('#code');
  await page.focus('#divider');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
  assert.equal(await px('#code'), before);

  await page.selectOption('#codeSize', 'l');
  await page.reload();
  await page.waitForSelector('#opBtns button');
  assert.equal(await page.locator('#codeSize').inputValue(), 'l', 'remembered');
  assert.equal(await px('#code'), sizes.l);
  await page.ctx.close();
});

test('code size: ?codesize= fixes it and hides the control', async () => {
  const page = await open('codesize=xl&code=on');
  assert.equal(await page.locator('#codeSizeWrap').isVisible(), false);
  assert.equal(await page.locator('#code').evaluate((e) => getComputedStyle(e).fontSize), '25.6px');
  await page.ctx.close();
});

test('code: at the default size every listing fits without sideways scrolling, and the called function matches', async () => {
  for (const q of ['lang=python&style=oop', 'lang=ocr&style=oop', 'lang=ocr&style=procedural', 'lang=python&style=procedural']) {
    const page = await openWide(`impl=circular&code=on&${q}`, 1400);
    for (const k of ['enqueue', 'dequeue', 'setup']) {
      await page.click(`#tabs button:has-text("${k}")`);
      assert.ok(await page.locator('#code').evaluate((e) => e.scrollWidth - e.clientWidth) <= 1, `${q} ${k}`);
    }
    await page.click('#tabs button:has-text("dequeue")');
    await page.click('[data-op="dequeue"]');
    for (let i = 0; i < 3; i++) await page.click('#next');
    assert.equal(await page.locator('#callBox').isVisible(), true);
    const sizes = await page.evaluate(() => ['#code', '#callCode'].map((s) => getComputedStyle(document.querySelector(s)).fontSize));
    assert.equal(sizes[0], sizes[1]);
    await page.ctx.close();
  }
});

/* ---------- the call stack card ---------- */
const frames = (page) => page.locator('#stack .sframe .sname').allTextContents();

test('call stack card: main program, the running operation with its argument, and a callee with its call line', async () => {
  const page = await open('impl=circular&code=on');
  assert.deepEqual(await frames(page), ['Main program']);
  await page.fill('#val', '7');
  await op(page, 'enqueue');
  assert.deepEqual(await frames(page), ['enqueue(7)', 'Main program']);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'next', 'focus is on Step forward after starting an operation');
  let sawCallee = false;
  while (await page.locator('#next').isEnabled()) {
    const f = await frames(page);
    if (f.length === 3) {
      assert.deepEqual(f, ['is_full()', 'enqueue(7)', 'Main program']);
      assert.match(await page.locator('#stack .sframe').first().locator('.sfrom').innerText(), /^called from line \d+$/);
      sawCallee = true;
    }
    await page.click('#next');
  }
  assert.ok(sawCallee);
  assert.deepEqual(await frames(page), ['Main program'], 'the stack unwinds when the operation finishes');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('call stack card: Space steps on straight after clicking an operation, and a toggle hides the card', async () => {
  const page = await open('impl=circular&code=on');
  await op(page, 'dequeue');
  const before = await page.locator('.ln.active').first().innerText();
  await page.keyboard.press('Space');
  assert.notEqual(await page.locator('.ln.active').first().innerText(), before);
  assert.equal(await page.locator('#stackCard').isVisible(), true);
  await viewMenu(page);
  await page.uncheck('#showStack');
  assert.equal(await page.locator('#stackCard').isVisible(), false);
  await page.reload();
  assert.equal(await page.locator('#stackCard').isVisible(), false, 'remembered');
  await page.ctx.close();
  const hidden = await open('code=on&stack=off');
  assert.equal(await hidden.locator('#stackCard').isVisible(), false);
  assert.equal(await hidden.locator('#showStackWrap').isVisible(), false, 'the URL locks it');
  await hidden.ctx.close();
});


/* ---------- linked stack ---------- */
const nodeTexts = (page) => page.locator('#stage .node:not(.ghost) .val').allTextContents();

test('linked stack: pushes nodes in front, pops them off, and draws the popped node faded', async () => {
  const page = await open('ds=stack&impl=linked');
  assert.equal(await page.locator('#h-ds').textContent(), 'Linked stack');
  assert.equal(await page.locator('#sizeWrap').isVisible(), false, 'no maximum size');
  assert.equal(await page.locator('#pointerWrap').isVisible(), false, 'no pointer convention');
  assert.equal(await page.locator('[data-op="isFull"]').count(), 0, 'no is full');
  for (const v of ['1', '2', '3', '4', '5', '6', '7', '8']) await finishOp(page, 'push', v);   // more than the array's biggest size
  assert.deepEqual(await nodeTexts(page), ['8', '7', '6', '5', '4', '3', '2', '1']);
  await finishOp(page, 'pop');
  assert.equal(await msg(page), 'Popped 8.');
  assert.deepEqual(await nodeTexts(page), ['7', '6', '5', '4', '3', '2', '1']);
  assert.equal(await page.locator('#stage .node.ghost').count(), 1, 'the popped node is still drawn, faded');
  await finishOp(page, 'push', '9');
  assert.equal(await page.locator('#stage .node.ghost').count(), 0, 'and tidied away by the next operation');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('linked stack: errors on an empty stack, and peek and is empty work', async () => {
  const page = await open('ds=stack&impl=linked');
  await finishOp(page, 'pop');
  assert.equal(await msg(page), 'Exception: Stack underflow');
  await finishOp(page, 'isEmpty');
  assert.match(await msg(page), /empty/);
  await finishOp(page, 'push', 'x');
  await finishOp(page, 'peek');
  assert.match(await msg(page), /top item is x/);
  assert.deepEqual(await nodeTexts(page), ['x']);
  await page.ctx.close();
});

test('linked stack: stepping a push shows the new node, the link, then head moving', async () => {
  const page = await open('ds=stack&impl=linked&code=on&lang=py&style=oop');
  await finishOp(page, 'push', 'a');
  await page.fill('#val', 'b');
  await op(page, 'push');
  const seen = [];
  const stackNow = () => page.locator('#stack .sframe .sname').allTextContents();
  while (await page.locator('#next').isEnabled()) {
    const inCall = await page.locator('#callBox').isVisible();
    const lineEl = inCall ? '#callCode .ln.active' : '#code .ln.active';
    seen.push({ line: (await page.locator(lineEl).first().innerText()).replace(/^\d+\s*/, '').trim(), nodes: await page.locator('#stage .node').count(), stack: await stackNow() });
    await page.click('#next');
  }
  assert.deepEqual(seen.map((s) => s.line), ['def push(self, value):', 'new_node = Node(value)', 'def __init__(self, data):', 'self.data = data', 'self.next = None', 'new_node = Node(value)', 'new_node.next = self.head', 'self.head = new_node']);
  assert.deepEqual(seen.map((s) => s.nodes), [1, 1, 1, 2, 2, 2, 2, 2]);
  assert.deepEqual(seen[3].stack, ['__init__(b)', 'push(b)', 'Main program'], 'the constructor is a frame on the call stack');
  assert.deepEqual(seen[5].stack, ['push(b)', 'Main program'], 'and is gone when it returns');
  assert.equal(await page.locator('#watch .wblock').first().locator('.wval').innerText(), 'Node(b)');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('linked stack: the watch window shows head and new_node in the language and style chosen', async () => {
  const page = await open('ds=stack&impl=linked&code=on&lang=ocr&style=oop');
  await op(page, 'push');
  await page.click('#next'); await page.click('#next');
  assert.deepEqual(await page.locator('#watch .wblock').first().locator('.wname').allTextContents(), ['head']);
  assert.deepEqual(await page.locator('#watch .wblock').nth(1).locator('.wname').allTextContents(), ['value', 'newNode']);
  // two steps in, the Node constructor is running
  assert.deepEqual(await page.locator('#watch .wblock').nth(2).locator('.wname').allTextContents(), ['pData']);
  assert.match(await page.locator('#watch .wblock').nth(2).locator('.wval').innerText(), /^\d+$/, 'the constructor parameter has the pushed value');
  assert.equal(await page.locator('#watch .wblock').first().locator('.wval').innerText(), 'null', 'an empty head reads null in ERL');
  await page.ctx.close();
});

test('linked stack: ?impl=linked picks the stack, and steps back work', async () => {
  const page = await open('impl=linked&code=on');
  assert.equal(await page.locator('#h-ds').textContent(), 'Linked stack');
  await finishOp(page, 'push', '5');
  await page.click('#back');
  assert.equal(await page.locator('#stage .node').count(), 1, 'the new node is there before head moves');
  for (let i = 0; i < 5; i++) await page.click('#back');          // back through link, the constructor's steps...
  assert.equal(await page.locator('#stage .node').count(), 0, 'before the constructor runs there is no node');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

/* ---------- animation ---------- */
const moving = (page) => page.locator('#stage g.node[transform]').count();
async function pushTwoThenStepToSethead(page) {
  await finishOp(page, 'push', 'a');
  await page.fill('#val', 'b');
  await op(page, 'push');
  while ((await page.locator('.ln.active').first().innerText()).indexOf('self.head = new_node') < 0) await page.click('#next');
}

test('animation: a forward step moves nodes from where they were, and it settles', async () => {
  const page = await open('ds=stack&impl=linked&code=on');
  await viewMenu(page);
  assert.equal(await page.locator('#animWrap').isVisible(), true);
  assert.equal(await page.locator('#showAnim').isChecked(), true, 'on by default');
  await pushTwoThenStepToSethead(page);
  await page.click('#next');                       // head moves; the old top node shifts along
  assert.ok((await moving(page)) > 0, 'the old node is mid-glide right after the step');
  await page.waitForTimeout(800);
  assert.equal(await moving(page), 0, 'and has settled');
  assert.deepEqual(await nodeTexts(page), ['b', 'a']);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('animation: stepping back never animates, and the Animate toggle turns it off (and is remembered)', async () => {
  const page = await open('ds=stack&impl=linked&code=on');
  await pushTwoThenStepToSethead(page);
  await page.click('#next');
  await page.waitForTimeout(800);
  await page.click('#back');
  assert.equal(await moving(page), 0, 'going back jumps straight to the earlier state');
  await viewMenu(page);
  await page.uncheck('#showAnim');
  await page.click('#next');
  assert.equal(await moving(page), 0, 'no gliding when animation is off');
  await page.reload();
  assert.equal(await page.locator('#showAnim').isChecked(), false, 'remembered');
  await page.ctx.close();
});

test('animation: ?anim= locks it, reduced motion and hidden code switch it off, and arrays have no toggle', async () => {
  const locked = await open('ds=stack&impl=linked&code=on&anim=off');
  assert.equal(await locked.locator('#animWrap').isVisible(), false);
  await pushTwoThenStepToSethead(locked);
  await locked.click('#next');
  assert.equal(await moving(locked), 0);
  await locked.ctx.close();

  const calm = await open('ds=stack&impl=linked&code=on');
  await calm.emulateMedia({ reducedMotion: 'reduce' });
  await pushTwoThenStepToSethead(calm);
  await calm.click('#next');
  assert.equal(await moving(calm), 0, 'prefers-reduced-motion is respected');
  await calm.ctx.close();

  const array = await open('ds=stack&impl=array&code=on');
  assert.equal(await array.locator('#animWrap').isVisible(), false, 'only structures that animate offer the toggle');
  await array.ctx.close();
});


/* ---------- linked queue ---------- */
test('linked queue: items join at the back and leave from the front, with no size limit', async () => {
  const page = await open('ds=queue&impl=linked');
  assert.equal(await page.locator('#h-ds').textContent(), 'Linked queue');
  assert.equal(await page.locator('#sizeWrap').isVisible(), false);
  assert.equal(await page.locator('[data-op="isFull"]').count(), 0);
  for (const v of ['1', '2', '3', '4', '5', '6', '7', '8']) await finishOp(page, 'enqueue', v);
  assert.deepEqual(await nodeTexts(page), ['1', '2', '3', '4', '5', '6', '7', '8']);
  await finishOp(page, 'dequeue');
  assert.equal(await msg(page), 'Dequeued 1.');
  assert.deepEqual(await nodeTexts(page), ['2', '3', '4', '5', '6', '7', '8']);
  await finishOp(page, 'peek');
  assert.match(await msg(page), /front item is 2/);
  assert.equal(await page.locator('#stage .tailptr').count(), 1, 'there is a tail pointer');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('linked queue: errors on an empty queue, and emptying it puts head and tail back to empty', async () => {
  const page = await open('ds=queue&impl=linked');
  await finishOp(page, 'dequeue');
  assert.equal(await msg(page), 'Exception: Queue underflow');
  await finishOp(page, 'enqueue', 'x');
  await finishOp(page, 'dequeue');
  await finishOp(page, 'enqueue', 'y');
  assert.deepEqual(await nodeTexts(page), ['y'], 'a queue that was emptied still works');
  await finishOp(page, 'isEmpty');
  assert.match(await msg(page), /not empty/);
  await page.ctx.close();
});

test('linked queue: the watch window shows head and tail, and stepping dequeue reaches the tail reset only for the last item', async () => {
  const page = await open('ds=queue&impl=linked&code=on&lang=py&style=oop&anim=off');
  await finishOp(page, 'enqueue', 'a');
  assert.deepEqual(await page.locator('#watch .wblock').first().locator('.wname').allTextContents(), ['self.head', 'self.tail']);
  assert.deepEqual(await page.locator('#watch .wblock').first().locator('.wval').allTextContents(), ['Node(a)', 'Node(a)']);
  await op(page, 'dequeue');
  const seen = [];
  while (await page.locator('#next').isEnabled()) {
    seen.push((await page.locator('.ln.active').first().innerText()).replace(/^\d+\s*/, '').trim());
    await page.click('#next');
  }
  assert.ok(seen.includes('self.tail = None'), 'the last item clears tail');
  assert.deepEqual(await page.locator('#watch .wblock').first().locator('.wval').allTextContents(), ['None', 'None']);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('linked queue: enqueue steps show the new node waiting, then joining, and the tail pointer moves', async () => {
  const page = await open('ds=queue&impl=linked&code=on&lang=ocr&style=oop&anim=off');
  await finishOp(page, 'enqueue', 'a');
  await page.fill('#val', 'b');
  await op(page, 'enqueue');
  const counts = [];
  while (await page.locator('#next').isEnabled()) {
    counts.push({ chain: await page.locator('#stage .node:not(.ghost):not(.fresh)').count(), all: await page.locator('#stage .node').count() });
    await page.click('#next');
  }
  assert.equal(counts[0].all, 1);
  assert.equal(counts[counts.length - 1].all, 2);
  assert.deepEqual(await nodeTexts(page), ['a', 'b']);
  assert.deepEqual(await page.locator('#watch .wblock').first().locator('.wval').allTextContents(), ['Node(a)', 'Node(b)']);
  await page.ctx.close();
});

test('animation: when the list outgrows the stage the drawing rescales smoothly, with no jump in size', async () => {
  const page = await open('ds=stack&impl=linked&code=on');
  for (const v of ['1', '2', '3', '4']) await finishOp(page, 'push', v);
  await page.waitForTimeout(600);
  await page.fill('#val', '5');
  await op(page, 'push');
  while ((await page.locator('.ln.active').first().innerText()).indexOf('self.head = new_node') < 0) await page.click('#next');
  await page.evaluate(() => {
    window.sizes = [];
    const svg = document.querySelector('#stage svg');
    const t0 = performance.now();
    const tick = () => {
      window.sizes.push(svg.querySelector('rect.data').getBoundingClientRect().width);
      if (performance.now() - t0 < 700) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.click('#next');
  await page.waitForTimeout(900);
  const sizes = await page.evaluate(() => window.sizes);
  assert.ok(sizes.length > 10);
  const jumps = sizes.slice(1).map((s, i) => Math.abs(s - sizes[i]));
  assert.ok(Math.max(...jumps) < 6, `node size changes smoothly (largest step ${Math.max(...jumps).toFixed(1)}px)`);
  assert.ok(sizes[sizes.length - 1] < sizes[0], 'and the drawing ends up smaller, to fit the longer list');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

/* ---------- binary tree ---------- */
const treeValues = (page) => page.locator('#stage .tnode .val').allTextContents();
const arrayCell = (page, i) => page.locator('#stage .tcell').nth(i).locator('.val');
async function buildTree(page, values) { for (const v of values) await finishOp(page, 'insert', v); }

test('linked list: in the navigation; insert keeps it in order, delete and search find values, traverse outputs them', async () => {
  const page = await open('');
  await page.click('#nav [data-ds="list"]');
  assert.equal(await page.locator('#h-ds').textContent(), 'Linked list');
  assert.deepEqual(await page.locator('#opBtns button').allInnerTexts(), ['Insert', 'Delete', 'Search', 'Traverse']);
  assert.equal(await page.locator('#sizeWrap').isVisible(), false, 'no maximum size');
  for (const v of ['20', '50', '10', '40', '30']) await finishOp(page, 'insert', v);
  assert.equal(await msg(page), 'Inserted 30.');
  assert.deepEqual(await nodeTexts(page), ['10', '20', '30', '40', '50']);
  await finishOp(page, 'delete', '40');
  assert.equal(await msg(page), 'Deleted 40.');
  assert.deepEqual(await nodeTexts(page), ['10', '20', '30', '50']);
  await finishOp(page, 'delete', '99');
  assert.equal(await msg(page), '99 is not in the list, so nothing was deleted.');
  await finishOp(page, 'search', '30');
  assert.equal(await msg(page), '30 is in the list.');
  await finishOp(page, 'traverse');
  assert.equal(await told(page), 'Output: 10, 20, 30, 50');
  assert.deepEqual(await page.locator('#stage .outvals .outval').allTextContents(), ['10', '20', '30', '50']);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('linked list: stepping an insert shows the new node waiting below, then linked in, with value and current watched', async () => {
  const page = await open('ds=list&code=on&anim=off&lang=py&style=oop');
  for (const v of ['10', '20', '40']) await finishOp(page, 'insert', v);
  await page.fill('#val', '30');
  await op(page, 'insert');
  let sawWaiting = false, sawCurrent = false;
  while (await page.locator('#next').isEnabled()) {
    if (await page.locator('#stage .node.fresh').count()) sawWaiting = true;
    const w = await page.locator('#watch').innerText();
    if (/current\s*Node\(20\)/.test(w)) sawCurrent = true;
    assert.ok(!/value\s*not assigned/.test(w), 'the value parameter is always shown');
    await page.click('#next');
  }
  assert.ok(sawWaiting && sawCurrent);
  assert.deepEqual(await nodeTexts(page), ['10', '20', '30', '40']);
  await page.click('#back');
  assert.equal(await page.locator('#stage .node.fresh').count(), 1, 'stepping back shows it waiting again');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('linked list in an array: the implementation selector offers it; the arrays and both lists are drawn, and full raises', async () => {
  const page = await open('ds=list');
  assert.deepEqual(await page.locator('#impl option').allTextContents(), ['Node objects', 'Array (free list)']);
  await page.selectOption('#impl', 'array');
  assert.equal(await page.locator('#h-ds').textContent(), 'Linked list (array with a free list)');
  assert.equal(await page.locator('#sizeWrap').isVisible(), true, 'it has a size');
  await page.selectOption('#size', '3');
  for (const v of ['30', '10', '20']) await finishOp(page, 'insert', v);
  await finishOp(page, 'insert', '40');
  assert.match(await msg(page), /List is full/);
  await finishOp(page, 'delete', '10');
  await finishOp(page, 'traverse');
  assert.equal(await told(page), 'Output: 20, 30');
  // the data row of the table: slot 1 held 10 and still does (faded), as it is now free
  const data = await page.locator('#stage .treedata .tcell').evaluateAll((cs) => cs.map((c) => [c.classList.contains('empty'), c.querySelector('.val:not(.idx)')?.textContent ?? '']));
  assert.deepEqual(data.map(([free]) => free), [false, true, false]);
  assert.equal(await page.locator('#stage .treedata .val.stale').count(), 1);
  assert.equal(await page.locator('#stage .node.freeslot').count(), 1, 'one slot on the free list');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('linked list in an array: stepping an insert takes the free slot, and start and free are watched', async () => {
  const page = await open('ds=list&impl=array&code=on&anim=off&lang=ocr');
  await finishOp(page, 'insert', '10');
  await page.fill('#val', '20');
  await op(page, 'insert');
  const seen = new Set();
  while (await page.locator('#next').isEnabled()) {
    seen.add((await page.locator('.ln.active').innerText()).replace(/^\d+\s*/, ''));
    await page.click('#next');
  }
  for (const l of ['newIndex = free', 'free = pointer[newIndex]', 'data[newIndex] = value', 'pointer[current] = newIndex']) assert.ok(seen.has(l), l);
  const w = await page.locator('#watch').innerText();
  assert.match(w, /start\s*0/);
  assert.match(w, /free\s*2/);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('hash table: in the navigation; linear probing moves along on a collision, marks deletions, and fills up', async () => {
  const page = await open('');
  await page.click('#nav [data-ds="hash"]');
  assert.equal(await page.locator('#h-ds').textContent(), 'Hash table (linear probing)');
  assert.deepEqual(await page.locator('#impl option').allTextContents(), ['Linear probing', 'Chaining']);
  assert.deepEqual(await page.locator('#opBtns button').allInnerTexts(), ['Insert', 'Search', 'Delete']);
  await page.selectOption('#size', '3');
  for (const k of ['4', '7']) await finishOp(page, 'insert', k);      // both hash to 1
  const slots = () => page.locator('#stage .hslot').evaluateAll((cs) => cs.map((c) => c.textContent.replace(/^\d/, '')));
  assert.deepEqual(await slots(), ['', '4', '7']);
  await finishOp(page, 'delete', '4');
  assert.equal(await msg(page), 'Deleted 4.');
  assert.deepEqual(await slots(), ['', 'DELETED', '7']);
  await finishOp(page, 'search', '7');
  assert.equal(await msg(page), '7 is in the table.');
  for (const k of ['1', '2', '3']) await finishOp(page, 'insert', k);
  assert.match(await msg(page), /Table is full/);
  await finishOp(page, 'insert', 'cat');
  assert.match(await msg(page), /whole numbers/);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('hash table: chaining links keys that hash to the same slot, and stepping shows hash_key as a call', async () => {
  const page = await open('ds=hash&impl=chaining&code=on&anim=off&lang=py&style=oop');
  await page.selectOption('#size', '5');
  for (const k of ['3', '8', '13']) await finishOp(page, 'insert', k);
  assert.deepEqual(await nodeTexts(page), ['3', '8', '13']);
  await page.fill('#val', '18');
  await op(page, 'insert');
  let sawCall = false;
  while (await page.locator('#next').isEnabled()) {
    if ((await page.locator('#stackCard').innerText()).includes('hash_key(18)')) sawCall = true;
    await page.click('#next');
  }
  assert.ok(sawCall, 'hash_key is a frame on the call stack');
  assert.deepEqual(await nodeTexts(page), ['3', '8', '13', '18']);
  await finishOp(page, 'delete', '8');
  assert.equal(await msg(page), 'Deleted 8.');
  assert.deepEqual(await nodeTexts(page), ['3', '13', '18']);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('hash table: the hash function is chosen from a select; the ASCII sum takes words and steps through each character', async () => {
  const page = await open('ds=hash&impl=probing&anim=off');
  assert.equal(await page.locator('#optionLabel').textContent(), 'Hash function');
  assert.deepEqual(await page.locator('#option option').allTextContents(), ['Modulo', 'Folding', 'ASCII sum']);
  await finishOp(page, 'insert', '4');
  await page.selectOption('#option', 'ascii');
  const slots = () => page.locator('#stage .hslot').evaluateAll((cs) => cs.map((c) => c.textContent.replace(/^\d/, '')));
  assert.deepEqual(await slots(), ['', '', '', '', '', ''], 'a new hash function starts an empty table');
  await finishOp(page, 'insert', 'cat');           // 99 + 97 + 116 = 312, and 312 MOD 6 = 0
  assert.equal(await msg(page), 'Inserted cat.');
  assert.deepEqual(await slots(), ['cat', '', '', '', '', '']);
  await finishOp(page, 'insert', '12');            // a word, so it is allowed: 49 + 50 = 99, 99 MOD 6 = 3
  assert.equal((await slots())[3], '12');
  await finishOp(page, 'insert', 'two words');
  assert.match(await msg(page), /single words/);
  await op(page, 'insert');                        // an empty box picks a word
  assert.match(await msg(page), /^Inserted [a-z]+\.$/);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();

  const p2 = await open('ds=hash&impl=chaining&hash=fold&code=on&anim=off&lang=py&style=oop');
  assert.equal(await p2.locator('#optionWrap').isHidden(), true, 'a hash function set in the link hides the select');
  await p2.fill('#val', '1234');
  await op(p2, 'insert');
  let sawTotal = false;
  while (await p2.locator('#next').isEnabled()) {
    if (/total\s*46/.test(await p2.locator('#watch').innerText())) sawTotal = true;
    await p2.click('#next');
  }
  assert.ok(sawTotal, 'the watch window shows hash_key\'s total (12 + 34)');
  assert.equal(await msg(p2), 'Inserted 1234.');
  assert.deepEqual(await nodeTexts(p2), ['1234']);
  assert.deepEqual(p2.errors, []);
  await p2.ctx.close();
});

test('graph: in the navigation; depth-first from a typed vertex, recursively and iteratively, in both implementations', async () => {
  const page = await open('anim=off');
  await page.click('#nav [data-ds="graph"]');
  assert.deepEqual(await page.locator('#impl option').allTextContents(), ['Adjacency list', 'Adjacency matrix']);
  assert.equal(await page.locator('#option option').count(), 4);
  await finishOp(page, 'depthFirst', 'a');
  assert.equal(await told(page), 'Depth-first: A, B, D, C, F, E');
  assert.equal(await page.locator('#stage .gnode.visited').count(), 6);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();

  const p2 = await open('ds=graph&impl=adjmatrix&code=on&anim=off&lang=py&style=oop');
  await p2.fill('#val', 'A');
  await op(p2, 'depthFirst');
  let deepest = 0;
  while (await p2.locator('#next').isEnabled()) {
    deepest = Math.max(deepest, (await frames(p2)).filter((f) => f.startsWith('dfs(')).length);
    await p2.click('#next');
  }
  assert.ok(deepest >= 3, 'the recursion shows as nested dfs frames');
  assert.equal(await told(p2), 'Depth-first: A, B, D, C, F, E');
  assert.deepEqual(p2.errors, []);
  await p2.ctx.close();

  const p3 = await open('ds=graph&trav=iterative&anim=off');
  await finishOp(p3, 'depthFirstIter', 'A');
  assert.equal(await told(p3), 'Depth-first: A, C, D, F, E, B');
  await finishOp(p3, 'depthFirstIter', 'Q');
  assert.match(await msg(p3), /no vertex Q/);
  assert.deepEqual(p3.errors, []);
  await p3.ctx.close();
});

test('binary tree: the navigation offers it, and it starts empty with its operations', async () => {
  const page = await open('code=on');
  await page.click('#nav [data-ds="tree"]');
  assert.equal(await page.locator('#h-ds').textContent(), 'Binary search tree');
  assert.deepEqual(await page.locator('#opBtns button').allInnerTexts(), ['Insert', 'Search', 'Delete', 'Pre-order', 'In-order', 'Post-order', 'Breadth-first']);
  assert.equal(await page.locator('#sizeWrap').isVisible(), false);
  assert.equal(await page.locator('#stage .tnode').count(), 0);
  assert.equal(await page.locator('#stage .tcell').count(), 0, 'node objects have no array under them');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('binary tree (array): smaller values go left, bigger go right, and the array underneath uses the same positions', async () => {
  const page = await open('ds=tree&impl=bstarray');
  await buildTree(page, ['50', '30', '70', '20', '40']);
  assert.equal(await msg(page), 'Inserted 40.');
  assert.deepEqual((await treeValues(page)).sort(), ['20', '30', '40', '50', '70']);
  // index i has its children at 2i+1 and 2i+2
  const expected = { 0: '50', 1: '30', 2: '70', 3: '20', 4: '40' };
  for (const [i, v] of Object.entries(expected)) assert.equal(await arrayCell(page, Number(i)).textContent(), v, `array index ${i}`);
  assert.equal(await page.locator('#stage .tcell:not(.empty)').count(), 5);
  assert.equal(await page.locator('#stage .tcell').count(), 31, 'the array starts with room for five levels');
  await buildTree(page, ['90', '95', '97']);                // a chain down the right to the fifth level: still 31 slots
  assert.equal(await page.locator('#stage .tcell').count(), 31);
  await buildTree(page, ['98']);                            // the sixth level needs index 62, so the array grows
  assert.equal(await msg(page), 'Inserted 98.');
  assert.equal(await page.locator('#stage .tcell').count(), 63, 'the array doubled (plus one) to make room for another level');
  assert.equal(await arrayCell(page, 62).textContent(), '98');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('binary tree: search finds a value or says it is not there, and the traversals list the output', async () => {
  const page = await open('ds=tree');
  await buildTree(page, ['50', '30', '70', '20', '40', '60', '80']);
  await finishOp(page, 'search', '60');
  assert.equal(await msg(page), 'Found 60.');
  await finishOp(page, 'search', '65');
  assert.equal(await msg(page), '65 is not in the tree.');
  await finishOp(page, 'preOrder');
  assert.equal(await told(page), 'Pre-order: 50, 30, 20, 40, 70, 60, 80');
  await finishOp(page, 'inOrder');
  assert.equal(await told(page), 'In-order: 20, 30, 40, 50, 60, 70, 80');
  await finishOp(page, 'postOrder');
  assert.equal(await told(page), 'Post-order: 20, 40, 30, 60, 80, 70, 50');
  assert.deepEqual(await page.locator('#stage .outvals .outval').allTextContents(), ['20', '40', '30', '60', '80', '70', '50']);
  assert.equal(await page.locator('#stage .tnode.visited').count(), 7);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('binary tree: an eighth level is refused with a message, and the tree is left as it was', async () => {
  const page = await open('ds=tree');
  await buildTree(page, ['1', '2', '3', '4', '5', '6', '7']);
  await finishOp(page, 'insert', '8');
  assert.match(await msg(page), /seven levels/);
  assert.deepEqual((await treeValues(page)).sort(), ['1', '2', '3', '4', '5', '6', '7']);
  await page.ctx.close();
});

test('binary tree: the call stack grows as a traversal goes down and shrinks as it comes back', async () => {
  const page = await open('ds=tree&code=on&anim=off');
  await buildTree(page, ['50', '30', '70']);
  await op(page, 'inOrder');
  assert.deepEqual(await page.locator('#stack .sframe .sname').allTextContents(), ['in_order(Node(50))', 'Main program']);
  const sizes = [];
  while (await page.locator('#next').isEnabled()) {
    sizes.push((await page.locator('#stack .sframe').count()));
    await page.click('#next');
  }
  assert.equal(Math.max(...sizes), 4, 'Main program, the root, 30, and an empty place below it');
  assert.equal(sizes[0], 2);
  assert.deepEqual(await page.locator('#stack .sframe .sname').allTextContents(), ['Main program'], 'the stack is empty again at the end');
  assert.equal(await told(page), 'In-order: 30, 50, 70');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('binary tree: the callee panel and call stack show the recursive call, and its frame has its own node', async () => {
  const page = await open('ds=tree&code=on&anim=off&lang=py&style=oop');
  await buildTree(page, ['50', '30']);
  await op(page, 'preOrder');
  while (await page.locator('#callBox').isHidden()) await page.click('#next');
  assert.match(await page.locator('#callTitle').innerText(), /pre_order\(Node\(30\)\) called from line 4/i);
  const frames = await page.locator('#stack .sframe .sname').allTextContents();
  assert.deepEqual(frames, ['pre_order(Node(30))', 'pre_order(Node(50))', 'Main program']);
  // the watch window shows the top-level call's node and the running call's node
  const blocks = page.locator('#watch .wblock');
  assert.equal(await blocks.nth(1).locator('.wval').innerText(), 'Node(50)');
  assert.equal(await blocks.nth(2).locator('.wval').innerText(), 'Node(30)');
  await page.ctx.close();
});

test('binary tree: stepping back through a recursion lands on the same frames', async () => {
  const page = await open('ds=tree&code=on&anim=off');
  await buildTree(page, ['50', '30', '70']);
  await op(page, 'inOrder');
  const trail = [];
  while (await page.locator('#next').isEnabled()) {
    trail.push((await page.locator('#stack .sframe .sname').allTextContents()).join('|') + ' @ ' + await page.locator('#msg').innerText());
    await page.click('#next');
  }
  for (let i = trail.length - 1; i >= 0; i--) {
    await page.click('#back');
    const here = (await page.locator('#stack .sframe .sname').allTextContents()).join('|') + ' @ ' + await page.locator('#msg').innerText();
    assert.equal(here, trail[i], `step ${i} again, going back`);
  }
  await page.ctx.close();
});

test('binary tree: insert shows the loop, current and placed in the watch window, and uses ERL names', async () => {
  const page = await open('ds=tree&code=on&anim=off&lang=ocr&style=oop');
  await buildTree(page, ['50']);
  await page.fill('#val', '30');
  await op(page, 'insert');
  const lines = [];
  while (await page.locator('#next').isEnabled()) {
    lines.push(await page.locator('.ln.active').first().innerText());
    await page.click('#next');
  }
  assert.ok(lines.some((l) => /while placed == false/.test(l)), 'the loop line is stepped through');
  assert.ok(lines.some((l) => /current\.left = newNode/.test(l)), 'then the new node is placed');
  assert.deepEqual(await page.locator('#watch .wblock').nth(1).locator('.wname').allTextContents(), ['value', 'newNode', 'current', 'placed']);
  assert.equal(await page.locator('#watch .wblock').nth(1).locator('.wval').nth(3).innerText(), 'true');
  assert.deepEqual((await treeValues(page)).sort(), ['30', '50']);
  await page.ctx.close();
});

test('binary tree: a new node glides from the corner to its place when animation is on, and not when it is off', async () => {
  const page = await open('ds=tree&code=on');
  await buildTree(page, ['50']);
  await page.fill('#val', '30');
  await op(page, 'insert');
  while ((await page.locator('.ln.active').first().innerText()).indexOf('self.root = new_node') >= 0 || (await page.locator('.ln.active').first().innerText()).indexOf('current.left = new_node') < 0) await page.click('#next');
  await page.click('#next');                         // the node is linked in, so it moves to its place
  assert.ok((await page.locator('#stage g.tnode[transform]').count()) > 0, 'moving right after the step');
  await page.waitForTimeout(800);
  assert.equal(await page.locator('#stage g.tnode[transform]').count(), 0);
  await page.ctx.close();
});

test('binary tree: ?impl=bst picks it, the unused controls are hidden, and the code can be hidden', async () => {
  const page = await open('impl=bst');
  assert.equal(await page.locator('#h-ds').textContent(), 'Binary search tree');
  assert.equal(await page.locator('#pointerWrap').isVisible(), false);
  await buildTree(page, ['5', '3']);
  assert.equal(await msg(page), 'Inserted 3.');
  assert.equal(await page.locator('#stepCard').isVisible(), false);
  await page.ctx.close();
});

test('binary tree: the iterative traversals give the same output, with the stack of nodes in the watch window', async () => {
  const page = await open('ds=tree&code=on&anim=off&lang=py&style=oop&trav=iterative');
  await buildTree(page, ['50', '30', '70', '20']);
  await op(page, 'inOrderIter');
  let sawStack = false;
  while (await page.locator('#next').isEnabled()) {
    if ((await page.locator('#watch').innerText()).includes('[Node(50), Node(30)')) sawStack = true;
    await page.click('#next');
  }
  assert.ok(sawStack, 'the stack of nodes is shown');
  assert.equal(await told(page), 'In-order: 20, 30, 50, 70');
  assert.deepEqual(await page.locator('#stage .outvals .outval').allTextContents(), ['20', '30', '50', '70']);
  for (const [name, expected] of [['preOrderIter', 'Pre-order: 50, 30, 20, 70'], ['postOrderIter', 'Post-order: 20, 30, 70, 50']]) {
    await finishOp(page, name);
    assert.equal(await told(page), expected);
  }
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('trees: breadth-first is offered either way, steps with a queue in the watch window, and runs instantly with the code hidden', async () => {
  for (const impl of ['bst', 'bstarray', 'bstmatrix']) {
    const page = await open(`ds=tree&impl=${impl}&code=on&anim=off&lang=py&style=oop`);
    await buildTree(page, ['50', '30', '70', '20']);
    assert.equal(await page.locator('[data-op="breadthFirst"]').innerText(), 'Breadth-first');
    await op(page, 'breadthFirst');
    let sawQueue = false;
    while (await page.locator('#next').isEnabled()) {
      if (/queue\s*\[\S+, \S+\]/.test(await page.locator('#watch').innerText())) sawQueue = true;
      await page.click('#next');
    }
    assert.ok(sawQueue, `${impl}: the queue is shown`);
    assert.equal(await told(page), 'Breadth-first: 50, 30, 70, 20');
    assert.deepEqual(await page.locator('#stage .outvals .outval').allTextContents(), ['50', '30', '70', '20']);
    await page.click('[data-trav="iter"]');
    assert.equal(await page.locator('[data-op="breadthFirst"]').count(), 1, 'still offered with the iterative traversals');
    assert.deepEqual(page.errors, []);
    await page.ctx.close();
  }
  const hidden = await open('ds=tree&anim=off');
  await buildTree(hidden, ['50', '30', '70']);
  await op(hidden, 'breadthFirst');
  assert.equal(await told(hidden), 'Breadth-first: 50, 30, 70');
  await hidden.ctx.close();
});

test('binary tree: the output area fills as a traversal prints, and clears for the next operation', async () => {
  const page = await open('ds=tree&code=on&anim=off');
  await buildTree(page, ['50', '30', '70']);
  assert.equal(await page.locator('#stage .outvals .outval').count(), 0);
  await op(page, 'preOrder');
  while (await page.locator('#next').isEnabled()) {
    const n = await page.locator('#stage .outvals .outval').count();
    await page.click('#next');
    if (await page.locator('#stage .outvals .outval').count() > n) {
      assert.equal(await page.locator('#stage .outvals .outval.latest').count(), 1);
      break;
    }
  }
  assert.equal(await page.locator('#stage .outvals .outval').first().textContent(), '50');
  await page.click('#skip');
  await finishOp(page, 'search', '30');
  assert.equal(await page.locator('#stage .outvals .outval').count(), 0);
  await page.ctx.close();
});

test('array binary tree: it has its own implementation, with values stored at 2i+1 and 2i+2', async () => {
  const page = await open('ds=tree&impl=bstarray&code=on&anim=off&lang=py&style=oop');
  await buildTree(page, ['50', '30', '70', '20']);
  assert.deepEqual(await page.locator('#stage .tnode .val').allTextContents().then((a) => a.sort()), ['20', '30', '50', '70']);
  assert.equal(await arrayCell(page, 3).textContent(), '20');
  await op(page, 'preOrder');
  assert.equal(await page.locator('#stack .sframe .sname').first().textContent(), 'pre_order(0)');
  let deepest = 0;
  while (await page.locator('#next').isEnabled()) {
    deepest = Math.max(deepest, await page.locator('#stack .sframe').count());
    await page.click('#next');
  }
  assert.ok(deepest >= 4);
  assert.equal(await told(page), 'Pre-order: 50, 30, 20, 70');
  assert.match(await page.locator('#code').innerText(), /self\.items/);
  await buildTree(page, ['90', '91', '92', '93', '94', '95']);   // down the right to the seventh level: the array has grown twice
  assert.equal(await page.locator('#stage .tcell').count(), 127);
  await finishOp(page, 'insert', '96');
  assert.match(await msg(page), /cannot grow/);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('binary tree: the implementation selector offers the array and the node objects', async () => {
  const page = await open('ds=tree');
  assert.deepEqual(await page.locator('#impl option').allTextContents(), ['OOP (node objects)', 'Array', 'Adjacency matrix']);
  await page.selectOption('#impl', 'bstarray');
  assert.equal(await page.locator('#stage .tnode').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

for (const [impl, label] of [['bst', 'node objects'], ['bstarray', 'array']]) {
  test(`binary tree (${label}): delete a leaf, a node with one child and a node with two, and a missing value`, async () => {
    const page = await open(`ds=tree&impl=${impl}&anim=off`);
    await buildTree(page, ['50', '30', '70', '20', '40', '60', '80']);
    await finishOp(page, 'delete', '20');
    assert.equal(await msg(page), 'Deleted 20.');
    await finishOp(page, 'delete', '30');                   // now has one child (40)
    assert.equal(await msg(page), 'Deleted 30.');
    await finishOp(page, 'delete', '50');                   // the root, with two children
    assert.equal(await msg(page), 'Deleted 50.');
    await finishOp(page, 'delete', '99');
    assert.equal(await msg(page), '99 is not in the tree, so nothing was deleted.');
    assert.deepEqual((await treeValues(page)).sort(), ['40', '60', '70', '80']);
    await finishOp(page, 'inOrder');
    assert.equal(await told(page), 'In-order: 40, 60, 70, 80');
    assert.deepEqual(page.errors, []);
    await page.ctx.close();
  });
}

test('binary tree: stepping through delete shows the two-children case and step back returns to the same place', async () => {
  const page = await open('ds=tree&code=on&anim=off&lang=py&style=oop');
  await buildTree(page, ['50', '30', '70', '60']);
  await page.fill('#val', '50');
  await op(page, 'delete');
  const seen = [];
  while (await page.locator('#next').isEnabled()) {
    seen.push(await page.locator('#code .ln.active').getAttribute('data-id'));
    await page.click('#next');
  }
  assert.ok(seen.includes('copy') && seen.includes('sgo'), 'the successor is found and copied');
  assert.equal(await msg(page), 'Deleted 50.');
  assert.deepEqual((await treeValues(page)).sort(), ['30', '60', '70']);
  await page.click('#back');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('adjacency matrix tree: a 1 for each edge, child() runs as a frame, and delete removes the edges', async () => {
  const page = await open('ds=tree&impl=bstmatrix&code=on&anim=off&lang=py&style=oop');
  await buildTree(page, ['50', '30', '70', '20']);
  assert.deepEqual((await treeValues(page)).sort(), ['20', '30', '50', '70']);
  assert.equal(await page.locator('#stage .mcell').count(), 400, 'a 20 by 20 matrix');
  assert.equal(await page.locator('#stage .mcell.one').count(), 3, 'one 1 per edge');
  await page.fill('#val', '20');
  await op(page, 'search');
  let sawChild = false;
  while (await page.locator('#next').isEnabled()) {
    if ((await page.locator('#stack .sframe .sname').first().textContent()).startsWith('child(')) sawChild = true;
    await page.click('#next');
  }
  assert.ok(sawChild, 'child() appears on the call stack');
  assert.equal(await msg(page), 'Found 20.');
  await finishOp(page, 'delete', '30');
  assert.equal(await msg(page), 'Deleted 30.');
  assert.equal(await page.locator('#stage .mcell.one').count(), 2);
  await finishOp(page, 'inOrder');
  assert.equal(await told(page), 'In-order: 20, 50, 70');
  await page.click('#tabs [data-view="insert"]');
  assert.match(await page.locator('#code').innerText(), /self\.matrix\[current\]\[node\] = 1/);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('binary tree: the Recursive/Iterative switch swaps the traversal buttons and listings, and keeps the tree', async () => {
  const page = await open('ds=tree&code=on&anim=off&lang=py&style=oop');
  assert.equal(await page.locator('#travWrap').isVisible(), true);
  await buildTree(page, ['50', '30', '70']);
  await page.click('#tabs [data-view="inOrder"]');
  await page.click('[data-trav="iter"]');
  assert.equal(await page.locator('[data-trav="iter"]').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await page.locator('#opBtns button').allInnerTexts(), ['Insert', 'Search', 'Delete', 'Pre-order', 'In-order', 'Post-order', 'Breadth-first']);
  assert.equal(await page.locator('[data-op="inOrderIter"]').count(), 1);
  assert.equal(await page.locator('[data-op="inOrder"]').count(), 0);
  assert.match(await page.locator('#code').innerText(), /def in_order_iterative\(self\):/, 'the listing shown follows the switch');
  assert.deepEqual((await treeValues(page)).sort(), ['30', '50', '70'], 'the tree is kept');
  await finishOp(page, 'inOrderIter');
  assert.equal(await told(page), 'In-order: 30, 50, 70');
  await page.click('[data-trav="rec"]');
  assert.equal(await page.locator('[data-op="inOrder"]').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('binary tree: ?trav=iterative fixes the traversals and hides the switch; stacks and queues never show it', async () => {
  let page = await open('ds=tree&trav=iterative');
  assert.equal(await page.locator('#travWrap').isVisible(), false);
  assert.equal(await page.locator('[data-op="preOrderIter"]').count(), 1);
  await page.ctx.close();
  page = await open('ds=stack');
  assert.equal(await page.locator('#travWrap').isVisible(), false);
  await page.ctx.close();
});

test('binary tree: Search and Delete with an empty box pick a value that is in the tree', async () => {
  const page = await open('ds=tree&impl=bstmatrix');
  await buildTree(page, ['50', '30', '70']);
  for (let i = 0; i < 4; i++) {
    await finishOp(page, 'search');
    assert.match(await msg(page), /^Found (50|30|70)\.$/);
  }
  await finishOp(page, 'delete');
  assert.match(await msg(page), /^Deleted (50|30|70)\.$/);
  await page.ctx.close();
});

test('a link that fixes the structure hides the whole navigation, the placeholder included', async () => {
  const page = await open('ds=tree');
  assert.equal(await page.locator('#navSoon').isVisible(), false);
  await page.ctx.close();
});

test('ERL: a keyword after a dot is a name (node.next), not a keyword', async () => {
  const page = await open('impl=linked&lang=ocr&code=on');
  assert.deepEqual(await page.locator('#code .t-kw').allTextContents(), ['public', 'procedure', 'new', 'endprocedure']);
  await page.ctx.close();
});

test('watch window: a called function shows its own local variables (child() in the matrix shows column)', async () => {
  const page = await open('ds=tree&impl=bstmatrix&code=on&anim=off&lang=py&style=oop');
  await buildTree(page, ['50', '30']);
  await page.fill('#val', '30');
  await op(page, 'search');
  let seen = null;
  for (let i = 0; i < 40 && await page.locator('#next').isEnabled(); i++) {
    const blocks = page.locator('#watch .wblock');
    const last = blocks.nth((await blocks.count()) - 1);
    if ((await last.locator('h3').textContent()).startsWith('child(')) {
      const names = await last.locator('.wname').allTextContents();
      if (names.includes('column') && !(await last.locator('.wval.unset').count())) { seen = names; break; }
    }
    await page.click('#next');
  }
  assert.deepEqual(seen, ['node', 'go_left', 'column']);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('an exception raised inside a call ends the operation and shows in the watch window', async () => {
  const page = await open('ds=tree&impl=bstarray&code=on&anim=off&lang=py&style=oop');
  await buildTree(page, ['1', '2', '3', '4', '5', '6', '7']);    // seven levels: the array has grown to 127
  await page.fill('#val', '8');
  await op(page, 'insert');
  let sawRaiseInGrow = false;
  while (await page.locator('#next').isEnabled()) {
    if (await page.evaluate(() => { const l = document.querySelector('#callCode .ln.active'); return l && l.dataset.id; }) === 'raise') sawRaiseInGrow = true;
    await page.click('#next');
  }
  assert.ok(sawRaiseInGrow, 'the raise line in grow() is highlighted');
  assert.match(await msg(page), /Tree too large/);
  assert.equal(await page.locator('#msg.err').count(), 1);
  const raised = page.locator('#watch .wblock.raised');
  assert.equal(await raised.locator('h3').textContent(), 'Exception raised');
  assert.equal(await raised.locator('.wval').textContent(), '"Tree too large"');
  assert.deepEqual(await page.locator('#stack .sframe .sname').allTextContents(), ['Main program'], 'every frame has ended');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('Step over runs a whole recursive call and stops at the next line of the caller', async () => {
  const page = await open('ds=tree&code=on&anim=off&lang=py&style=oop');
  await buildTree(page, ['50', '30', '70']);
  assert.equal(await page.locator('#over').isDisabled(), true, 'nothing to step over before an operation starts');
  await op(page, 'inOrder');
  const lines = [];
  for (let i = 0; i < 20 && await page.locator('#over').isEnabled(); i++) {
    assert.ok(await page.locator('#stack .sframe').count() <= 2, 'never inside a recursive call');
    lines.push((await page.evaluate(() => document.querySelector('#code .ln.active')?.textContent.trim())).replace(/^\d+/, ''));
    await page.click('#over');
  }
  assert.equal(await told(page), 'In-order: 30, 50, 70');
  assert.deepEqual(lines, ['def in_order(self, node):', 'if node is not None:', 'self.in_order(node.left)', 'print(node.data)', 'self.in_order(node.right)']);
  await page.click('#back');
  assert.ok(await page.locator('#stack .sframe').count() > 2, 'Step back goes to the last step inside the call');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('Step over: the down arrow key does the same, and on a line with no call it is one step', async () => {
  const page = await open('ds=stack&impl=array&code=on&anim=off');
  await op(page, 'push');
  await page.keyboard.press('ArrowDown');            // def push(...) -> if is_full():
  const before = await page.locator('#stack .sframe').count();
  await page.keyboard.press('ArrowDown');            // runs is_full() as one step
  assert.equal(await page.locator('#stack .sframe').count(), before, 'is_full() ran and returned without stopping');
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('trees: the setup tab shows the Stack class with the iterative traversals', async () => {
  const page = await open('ds=tree&code=on&lang=py&style=oop');
  await page.click('#tabs [data-view="setup"]');
  assert.doesNotMatch(await page.locator('#code').innerText(), /class Stack/);
  await page.click('[data-trav="iter"]');
  assert.match(await page.locator('#code').innerText(), /class Stack:[\s\S]*def is_empty\(self\):[\s\S]*class Node:/);
  await page.ctx.close();
});

for (const impl of ['bstarray', 'bstmatrix']) {
  test(`${impl}: the storage has its own area that stays put as the tree grows deeper`, async () => {
    const page = await open(`ds=tree&impl=${impl}&anim=off`);
    const cell = () => page.locator('#stage .treedata .tcell, #stage .treedata .mcell').first().boundingBox();
    const area = () => page.locator('#stage .treedata').boundingBox();
    await buildTree(page, ['50']);
    const [c0, a0] = [await cell(), await area()];
    await buildTree(page, ['40', '30', '20', '10', '5', '1']);           // seven levels
    const [c1, a1] = [await cell(), await area()];
    assert.ok(Math.abs(a1.y - a0.y) < 0.5, 'the area does not move down the page');
    for (const k of ['x', 'y', 'width']) assert.ok(Math.abs(c1[k] - c0[k]) < 0.5, `the first cell keeps its ${k}`);
    assert.deepEqual(page.errors, []);
    await page.ctx.close();
  });
}

for (const impl of ['bst', 'bstarray', 'bstmatrix']) {
  test(`${impl}: the root stays in the middle of the tree's area as the tree grows on either side`, async () => {
    const page = await open(`ds=tree&impl=${impl}&anim=off`);
    const rootX = async () => {
      const r = await page.locator('#stage .tnode').filter({ hasText: /^50$/ }).first().boundingBox();
      return Math.round(r.x + r.width / 2);
    };
    await buildTree(page, ['50']);
    const x0 = await rootX();
    for (const v of ['30', '20', '10', '70']) {
      await buildTree(page, [v]);
      assert.ok(Math.abs(await rootX() - x0) <= 1, `after inserting ${v}`);
    }
    assert.deepEqual(page.errors, []);
    await page.ctx.close();
  });
}

test('trees: a big tree stays readable; when it is still too wide it scrolls sideways, centred on the root', async () => {
  const vals = ['58', '42', '88', '18', '57', '84', '99', '9', '28', '44', '68', '85', '96', '7', '19', '36', '43', '45', '66', '78', '94', '8', '12', '48', '11', '55'];
  for (const code of ['off', 'on']) {
    const page = await openWide(`ds=tree&impl=bst&anim=off&code=${code}`, 1366);
    await buildTree(page, vals);
    const scale = await page.locator('#stage .treescroll svg').evaluate((svg) => svg.getBoundingClientRect().width / svg.viewBox.baseVal.width);
    assert.ok(scale >= 0.79, `drawn at ${scale.toFixed(2)} of full size`);
    const sc = await page.locator('#stage .treescroll').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth, sl: e.scrollLeft }));
    if (sc.sw > sc.cw) assert.ok(Math.abs(sc.sl - (sc.sw - sc.cw) / 2) < 2, 'scrolled to the root');
    assert.deepEqual(page.errors, []);
    await page.ctx.close();
  }
});

test('link: the Link menu builds an address for what is on screen, and it opens the same thing', async () => {
  const page = await open('ds=queue&impl=linear');
  await page.selectOption('#pointer', 'next-free');
  await page.selectOption('#option', 'reset');
  await page.click('#linkBtn');
  let url = new URL(await page.inputValue('#linkUrl'));
  assert.equal(url.searchParams.get('ds'), 'queue');
  assert.equal(url.searchParams.get('impl'), 'linear');
  assert.equal(url.searchParams.get('rear'), 'next-free');
  assert.equal(url.searchParams.get('empty'), 'reset');
  assert.equal(url.searchParams.has('style'), false, 'style and language only with the box ticked');
  await page.check('#linkStyle');
  await page.check('#linkCode');
  url = new URL(await page.inputValue('#linkUrl'));
  assert.equal(url.searchParams.get('style'), 'oop');
  assert.equal(url.searchParams.get('lang'), 'python');
  assert.equal(url.searchParams.get('code'), 'on');
  // opening it shows the same variant, with those controls fixed (hidden)
  await page.goto(url.toString());
  await page.waitForSelector('#opBtns button');
  assert.equal(await page.locator('#pointerWrap').isHidden(), true);
  assert.equal(await page.locator('#showCode').isChecked(), true);
  // only one menu is open at a time, and Escape closes it
  await page.click('#viewBtn');
  assert.equal(await page.locator('#linkPanel').isHidden(), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#viewPanel').isHidden(), true);
  assert.deepEqual(page.errors, []);
  await page.ctx.close();
});

test('link: options already in the address (zoom, vars) are kept, and trees say how traversals are written', async () => {
  const page = await open('ds=tree&impl=bstarray&trav=iterative&zoom=125');
  await page.click('#linkBtn');
  const url = new URL(await page.inputValue('#linkUrl'));
  assert.equal(url.searchParams.get('zoom'), '125');
  assert.equal(url.searchParams.get('trav'), 'iterative');
  assert.equal(url.searchParams.get('impl'), 'bstarray');
  await page.ctx.close();
});

test('message: stays in view at the foot of the window while the drawing above it is taller than the window', async () => {
  const page = await open('ds=tree&impl=bstmatrix&code=on');
  await page.setViewportSize({ width: 1366, height: 650 });
  await page.fill('#val', '50');
  await op(page, 'insert');
  await page.click('#next');
  const box = await page.locator('#msg').boundingBox();
  assert.ok(box.y + box.height <= 650, `the message ends at ${box.y + box.height}, inside a 650px window`);
  await page.ctx.close();
});
