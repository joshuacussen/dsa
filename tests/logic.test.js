/* Logic tests: no browser. Each operation's generator is run against a plain-array model of
   the structure, for every convention, with random operation sequences. Also checks that
   every line a generator highlights exists in the listing for every language and style. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { structures } from '../js/structures/index.js';
import { listing } from '../js/code-view.js';

function run(op, S, arg) {
  const L = {};
  const g = op.gen(S, L, arg);
  const steps = [];
  for (;;) {
    const r = g.next();
    if (r.done) return { steps, result: r.value };
    steps.push(r.value);
  }
}

// A tiny seeded random generator so failures are reproducible.
function rng(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}

/* Reference models: the obvious JS array version of each structure. */
const models = {
  stack: {
    add: (m, v, cap) => (m.length >= cap ? false : (m.push(v), true)),
    take: (m) => m.pop(),
    look: (m) => m[m.length - 1],
    ops: { add: 'push', take: 'pop' }
  },
  queue: {
    add: (m, v, cap) => (m.length >= cap ? false : (m.push(v), true)),
    take: (m) => m.shift(),
    look: (m) => m[0],
    ops: { add: 'enqueue', take: 'dequeue' }
  }
};

for (const [sid, st] of Object.entries(structures)) {
  const model = models[sid];
  for (const [cid, conv] of Object.entries(st.conventions)) {
    test(`${sid} (${cid}) matches a reference model over random operations`, () => {
      for (const size of [3, 4, 6, 8]) {
        const next = rng(size * 7919);
        const S = conv.init(size);
        const m = [];
        for (let n = 0; n < 400; n++) {
          const r = next();
          if (r < 0.4) {
            const v = String(Math.floor(next() * 99) + 1);
            const ok = model.add(m, v, size);
            const { result } = run(conv.ops[model.ops.add], S, v);
            assert.equal(!result.error, ok, `${model.ops.add} ${v}, size ${size}, step ${n}`);
          } else if (r < 0.7) {
            const expected = model.take(m);
            const { result } = run(conv.ops[model.ops.take], S);
            if (expected === undefined) assert.ok(result.error, 'removing from empty should error');
            else assert.equal(result.ret, expected);
          } else if (r < 0.85) {
            const { result } = run(conv.ops.peek, S);
            const expected = model.look(m);
            if (expected === undefined) assert.ok(result.error);
            else assert.equal(result.ret, expected);
          } else if (r < 0.93) {
            assert.equal(run(conv.ops.isEmpty, S).result.ret, m.length === 0);
          } else {
            assert.equal(run(conv.ops.isFull, S).result.ret, m.length === size);
          }
          // After every complete operation the drawn live slots must equal the model.
          const live = [];
          for (let i = 0; i < size; i++) if (conv.slot(S, i).kind === 'live') live.push(S.items[i]);
          assert.deepEqual(live.sort(), [...m].sort(), `live slots after step ${n}`);
        }
      }
    });

    test(`${sid} (${cid}) highlights only lines that exist, in every language and style`, () => {
      for (const lang of ['py', 'ocr']) {
        for (const style of ['oop', 'proc']) {
          for (const [key, op] of Object.entries(conv.ops)) {
            const ids = new Set(listing(op, lang, style).map((l) => l.id));
            // Fill the structure so that every branch (including errors) is exercised.
            for (const fill of [0, 2, 5]) {
              const S = conv.init(5);
              for (let i = 0; i < fill; i++) run(conv.ops[st.valueOp], S, String(i + 1));
              for (const extra of [0, 1, 2, 3]) {
                const S2 = structuredClone(S);
                for (let i = 0; i < extra; i++) run(conv.ops[st.valueOp], S2, 'x');
                for (const s of run(op, S2, 'v').steps) {
                  // A step inside a called operation highlights a line of the callee's listing.
                  const known = s.frame ? new Set(listing(conv.ops[s.frame], lang, style).map((l) => l.id)) : ids;
                  assert.ok(known.has(s.line), `${sid}/${cid}/${key}/${lang}/${style}: no line "${s.line}"`);
                  if (s.frame) assert.ok(ids.has(s.from), `${key} has no calling line "${s.from}"`);
                }
              }
            }
          }
        }
      }
    });
  }
}

test('queue conventions differ only in the order enqueue does its steps', () => {
  const orders = {};
  for (const [cid, conv] of Object.entries(structures.queue.conventions)) {
    orders[cid] = run(conv.ops.enqueue, conv.init(4), '7').steps
      .filter((s) => !s.frame)                       // ignore steps inside the isFull() call
      .map((s) => s.line)
      .filter((l, i, all) => l !== all[i - 1]);      // the 'if' line is visited before and after the call
  }
  assert.deepEqual(orders['last-item'], ['def', 'if', 'rear', 'set', 'inc']);
  assert.deepEqual(orders['next-free'], ['def', 'if', 'set', 'rear', 'inc']);
});

test('queue wraps round: the pointer after the last slot is 0', () => {
  for (const conv of Object.values(structures.queue.conventions)) {
    const S = conv.init(3);
    ['a', 'b', 'c'].forEach((v) => run(conv.ops.enqueue, S, v));
    run(conv.ops.dequeue, S);
    run(conv.ops.dequeue, S);
    run(conv.ops.enqueue, S, 'd');
    assert.equal(S.items[0], 'd', 'new item goes into slot 0');
    assert.equal(S.front, 2);
    assert.equal(S.length, 2);
  }
});

test('queue can be completely full and completely empty without confusion', () => {
  for (const conv of Object.values(structures.queue.conventions)) {
    const S = conv.init(3);
    for (const v of ['a', 'b', 'c']) run(conv.ops.enqueue, S, v);
    assert.equal(run(conv.ops.isFull, S).result.ret, true);
    assert.ok(run(conv.ops.enqueue, S, 'z').result.error, 'overflow');
    for (let i = 0; i < 3; i++) run(conv.ops.dequeue, S);
    assert.equal(run(conv.ops.isEmpty, S).result.ret, true);
    assert.ok(run(conv.ops.dequeue, S).result.error, 'underflow');
  }
});

test('hidden-code outcome messages do not mention the implementation', () => {
  const leaks = /items\[|front =|rear =|top =|%|\bMOD\b|\bself\b/;
  for (const st of Object.values(structures)) {
    for (const conv of Object.values(st.conventions)) {
      const S = conv.init(3);
      const outcomes = [];
      for (let i = 0; i < 5; i++) outcomes.push(run(conv.ops[st.valueOp], S, String(i)).result.msg);
      for (const k of st.opOrder) outcomes.push(run(conv.ops[k], S, '9').result.msg);
      for (const m of outcomes) assert.ok(!leaks.test(m), `leaky outcome message: ${m}`);
    }
  }
});

test('removing and peeking call isEmpty() as a step-through frame', () => {
  for (const [sid, st] of Object.entries(structures)) {
    const take = sid === 'stack' ? 'pop' : 'dequeue';
    for (const conv of Object.values(st.conventions)) {
      for (const key of [take, 'peek']) {
        for (const fill of [0, 2]) {
          const S = conv.init(4);
          for (let i = 0; i < fill; i++) run(conv.ops[st.valueOp], S, String(i));
          const { steps, result } = run(conv.ops[key], S);
          const framed = steps.filter((s) => s.frame);
          assert.ok(framed.length >= 2, `${sid}/${key}: callee steps are shown`);
          assert.ok(framed.every((s) => s.frame === 'isEmpty' && s.from === 'if'));
          // The call sits between two visits to the calling line, and the check follows it.
          const first = steps.findIndex((s) => s.frame);
          assert.equal(steps[first - 1].line, 'if');
          assert.equal(steps[first + framed.length].line, 'if');
          assert.equal(Boolean(result.error), fill === 0);
        }
      }
    }
  }
});

test('the listings for removing and peeking contain a call to is_empty', () => {
  const text = (op, lang, style) => listing(op, lang, style).map((l) => l.text).join('\n');
  for (const [sid, st] of Object.entries(structures)) {
    const conv = Object.values(st.conventions)[0];
    for (const key of [sid === 'stack' ? 'pop' : 'dequeue', 'peek']) {
      assert.match(text(conv.ops[key], 'py', 'oop'), /if self\.is_empty\(\):/);
      assert.match(text(conv.ops[key], 'py', 'proc'), /if is_empty\(\):/);
      assert.match(text(conv.ops[key], 'ocr', 'oop'), /if isEmpty\(\) then/);
    }
  }
});

test('pushing and enqueuing call isFull() as a step-through frame', () => {
  for (const st of Object.values(structures)) {
    for (const conv of Object.values(st.conventions)) {
      for (const fill of [0, 4]) {                       // not full, then full (size 4)
        const S = conv.init(4);
        for (let i = 0; i < fill; i++) run(conv.ops[st.valueOp], S, String(i));
        const { steps, result } = run(conv.ops[st.valueOp], S, 'v');
        const framed = steps.filter((s) => s.frame);
        assert.ok(framed.length >= 2, `${st.valueOp}: callee steps are shown`);
        assert.ok(framed.every((s) => s.frame === 'isFull' && s.from === 'if'));
        const first = steps.findIndex((s) => s.frame);
        assert.equal(steps[first - 1].line, 'if');
        assert.equal(steps[first + framed.length].line, 'if');
        assert.equal(Boolean(result.error), fill === 4);
      }
    }
  }
});

test('the listings for pushing and enqueuing contain a call to is_full', () => {
  const text = (op, lang, style) => listing(op, lang, style).map((l) => l.text).join('\n');
  for (const st of Object.values(structures)) {
    for (const conv of Object.values(st.conventions)) {
      const op = conv.ops[st.valueOp];
      assert.match(text(op, 'py', 'oop'), /if self\.is_full\(\):/);
      assert.match(text(op, 'py', 'proc'), /if is_full\(\):/);
      assert.match(text(op, 'ocr', 'oop'), /if isFull\(\) then/);
    }
  }
});
