/* Logic tests: no browser. Each operation's generator is run against a plain-array model of
   the structure, for every implementation and convention, with random operation sequences.
   Also checks that every line a generator highlights exists in the listing for every language
   and style, and that operations call isEmpty() and isFull() as frames. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { structures, allImplementations } from '../js/structures/index.js';
import { listing } from '../js/code-view.js';
import { call, raise, Raised } from '../js/structures/call.js';

// The array-based implementations have a maximum size, an isFull() and drawn slots; the linked ones do not.
const arrayImplementations = () => allImplementations().filter(({ impl }) => impl.bounded !== false);

/** Run an operation to the end, as the Runner does (an exception raised by the code ends it with an error). */
function run(op, S, arg) {
  const L = {};
  const g = op.gen(S, L, arg);
  const steps = [];
  for (;;) {
    let r;
    try { r = g.next(); } catch (e) {
      if (!(e instanceof Raised)) throw e;
      return { steps, L, result: { msg: e.msg, error: true, raised: e.exception } };
    }
    if (r.done) return { steps, L, result: r.value };
    steps.push(r.value);
  }
}

// A tiny seeded random generator so failures are reproducible.
/** A finished traversal as "In-order: 1, 2, 3" (its message names it; the values are in S.output). */
const told = (result, S) => {
  const t = result.msg.match(/^(.*?) ?[Tt]raversal finished\.$/);
  return t ? `${t[1] || 'Output'}: ${S.output.join(', ')}` : result.msg;
};

function rng(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}

const names = (impl) => (impl.noun === 'stack'
  ? { add: 'push', take: 'pop' }
  : { add: 'enqueue', take: 'dequeue' });

/* Reference models: the obvious JS array version of each structure. The linear queue is the odd
   one out: it can only use each slot once (until its pointers reset), so it also counts the
   slots used so far. */
function model(impl, conventionId) {
  const m = [];
  const linear = impl.id === 'linear';
  const resets = conventionId.endsWith('/reset');
  let used = 0;
  return {
    items: m,
    add(v, cap) {
      if (linear ? used >= cap : m.length >= cap) return false;
      m.push(v); used++;
      return true;
    },
    take() {
      const v = impl.noun === 'stack' ? m.pop() : m.shift();
      if (linear && resets && v !== undefined && m.length === 0) used = 0;
      return v;
    },
    look() { return impl.noun === 'stack' ? m[m.length - 1] : m[0]; },
    full(cap) { return linear ? used >= cap : m.length >= cap; }
  };
}

for (const { key, impl } of arrayImplementations()) {
  const n = names(impl);
  for (const [cid, conv] of Object.entries(impl.conventions)) {
    test(`${key} (${cid}) matches a reference model over random operations`, () => {
      for (const size of [3, 4, 6, 8]) {
        const next = rng(size * 7919);
        const S = conv.init(size);
        const ref = model(impl, cid);
        for (let step = 0; step < 400; step++) {
          const r = next();
          if (r < 0.4) {
            const v = String(Math.floor(next() * 99) + 1);
            const ok = ref.add(v, size);
            const { result } = run(conv.ops[n.add], S, v);
            assert.equal(!result.error, ok, `${n.add} ${v}, size ${size}, step ${step}`);
          } else if (r < 0.7) {
            const expected = ref.take();
            const { result } = run(conv.ops[n.take], S);
            if (expected === undefined) assert.ok(result.error, 'removing from empty should error');
            else assert.equal(result.ret, expected);
          } else if (r < 0.85) {
            const { result } = run(conv.ops.peek, S);
            const expected = ref.look();
            if (expected === undefined) assert.ok(result.error);
            else assert.equal(result.ret, expected);
          } else if (r < 0.93) {
            assert.equal(run(conv.ops.isEmpty, S).result.ret, ref.items.length === 0);
          } else {
            assert.equal(run(conv.ops.isFull, S).result.ret, ref.full(size));
          }
          // After every complete operation the drawn live slots must equal the model.
          const live = [];
          for (let i = 0; i < size; i++) if (conv.slot(S, i).kind === 'live') live.push(S.items[i]);
          assert.deepEqual([...live].sort(), [...ref.items].sort(), `live slots after step ${step}`);
        }
      }
    });

    test(`${key} (${cid}) highlights only lines that exist, in every language and style`, () => {
      for (const lang of ['py', 'ocr']) {
        for (const style of ['oop', 'proc']) {
          for (const [op, def] of Object.entries(conv.ops)) {
            const ids = new Set(listing(def, lang, style).map((l) => l.id));
            for (const fill of [0, 2, 5]) {
              const S = conv.init(5);
              for (let i = 0; i < fill; i++) run(conv.ops[impl.valueOp], S, String(i + 1));
              for (const extra of [0, 1, 2, 3]) {
                const S2 = structuredClone(S);
                for (let i = 0; i < extra; i++) run(conv.ops[impl.valueOp], S2, 'x');
                // Take everything out of some of them, so the "queue becomes empty" paths run too.
                if (extra === 3) for (let i = 0; i < 8; i++) run(conv.ops[n.take], S2);
                for (const s of run(def, S2, 'v').steps) {
                  // A step inside a called operation highlights a line of the callee's listing.
                  const known = s.frame ? new Set(listing(conv.ops[s.frame], lang, style).map((l) => l.id)) : ids;
                  assert.ok(known.has(s.line), `${key}/${cid}/${op}/${lang}/${style}: no line "${s.line}"`);
                  if (s.frame) assert.ok(ids.has(s.from), `${op} has no calling line "${s.from}"`);
                }
              }
            }
          }
        }
      }
    });
  }
}

const circular = structures.queue.implementations.circular;
const linear = structures.queue.implementations.linear;

test('queue conventions differ only in the order enqueue does its steps', () => {
  const caller = (conv) => run(conv.ops.enqueue, conv.init(4), '7').steps
    .filter((s) => !s.frame)                           // ignore steps inside the isFull() call
    .map((s) => s.line)
    .filter((l, i, all) => l !== all[i - 1]);          // the 'if' line is visited before and after the call
  assert.deepEqual(caller(circular.conventions['last-item']), ['def', 'if', 'rear', 'set', 'inc']);
  assert.deepEqual(caller(circular.conventions['next-free']), ['def', 'if', 'set', 'rear', 'inc']);
  assert.deepEqual(caller(linear.conventions['last-item/keep']), ['def', 'if', 'rear', 'set']);
  assert.deepEqual(caller(linear.conventions['next-free/keep']), ['def', 'if', 'set', 'rear']);
});

test('circular queue wraps round: the pointer after the last slot is 0', () => {
  for (const conv of Object.values(circular.conventions)) {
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

test('circular queue can be completely full and completely empty without confusion', () => {
  for (const conv of Object.values(circular.conventions)) {
    const S = conv.init(3);
    for (const v of ['a', 'b', 'c']) run(conv.ops.enqueue, S, v);
    assert.equal(run(conv.ops.isFull, S).result.ret, true);
    assert.ok(run(conv.ops.enqueue, S, 'z').result.error, 'overflow');
    for (let i = 0; i < 3; i++) run(conv.ops.dequeue, S);
    assert.equal(run(conv.ops.isEmpty, S).result.ret, true);
    assert.ok(run(conv.ops.dequeue, S).result.error, 'underflow');
  }
});

test('circular queue keeps a length attribute and the linear queue does not', () => {
  assert.ok('length' in circular.conventions['last-item'].init(4));
  assert.ok(!('length' in linear.conventions['last-item/keep'].init(4)));
});

test('linear queue wastes the slots behind front: it is "full" with free slots at the start', () => {
  for (const pointer of ['last-item', 'next-free']) {
    const conv = linear.conventions[`${pointer}/keep`];
    const S = conv.init(3);
    for (const v of ['a', 'b', 'c']) run(conv.ops.enqueue, S, v);
    run(conv.ops.dequeue, S);
    run(conv.ops.dequeue, S);                             // only c is left, but slots 0 and 1 are behind front
    assert.equal(run(conv.ops.isFull, S).result.ret, true, `${pointer}: full though two slots are free`);
    assert.ok(run(conv.ops.enqueue, S, 'd').result.error, `${pointer}: cannot add`);
    assert.equal(conv.slot(S, 0).kind, 'wasted');
    assert.equal(conv.slot(S, 1).kind, 'wasted');
    assert.equal(conv.slot(S, 2).kind, 'live');
    // Even once it is completely empty the queue stays unusable
    run(conv.ops.dequeue, S);
    assert.equal(run(conv.ops.isEmpty, S).result.ret, true);
    assert.equal(run(conv.ops.isFull, S).result.ret, true);
  }
});

test('linear queue that resets its pointers when it empties can be used again', () => {
  for (const pointer of ['last-item', 'next-free']) {
    const conv = linear.conventions[`${pointer}/reset`];
    const S = conv.init(3);
    for (const v of ['a', 'b', 'c']) run(conv.ops.enqueue, S, v);
    run(conv.ops.dequeue, S);
    run(conv.ops.dequeue, S);
    assert.equal(S.front, 2, 'not reset while c is still waiting');
    run(conv.ops.dequeue, S);                             // now empty
    assert.equal(S.front, 0);
    assert.equal(S.rear, pointer === 'last-item' ? -1 : 0);
    assert.equal(run(conv.ops.isFull, S).result.ret, false);
    assert.ok(!run(conv.ops.enqueue, S, 'd').result.error);
    assert.equal(S.items[0], 'd');
  }
});

test('linear queue never shows an inconsistent picture part way through an operation', () => {
  for (const [cid, conv] of Object.entries(linear.conventions)) {
    const S = conv.init(4);
    const liveCount = () => [0, 1, 2, 3].filter((i) => conv.slot(S, i).kind === 'live').length;
    for (const v of ['a', 'b']) run(conv.ops.enqueue, S, v);
    const g = conv.ops.dequeue.gen(S, {});
    let before = liveCount();
    for (let r = g.next(); !r.done; r = g.next()) {
      const now = liveCount();
      assert.ok(now <= before, `${cid}: live slots never increase during dequeue`);
      before = now;
    }
  }
});

test('hidden-code outcome messages do not mention the implementation', () => {
  const leaks = /items\[|front =|rear =|top =|%|\bMOD\b|\bself\b/;
  for (const { impl } of arrayImplementations()) {
    for (const conv of Object.values(impl.conventions)) {
      const S = conv.init(3);
      const outcomes = [];
      for (let i = 0; i < 5; i++) outcomes.push(run(conv.ops[impl.valueOp], S, String(i)).result.msg);
      for (const k of impl.opOrder) outcomes.push(run(conv.ops[k], S, '9').result.msg);
      for (const m of outcomes) assert.ok(!leaks.test(m), `leaky outcome message: ${m}`);
    }
  }
});

test('removing and peeking call isEmpty() as a step-through frame', () => {
  for (const { key, impl } of arrayImplementations()) {
    const n = names(impl);
    for (const conv of Object.values(impl.conventions)) {
      for (const k of [n.take, 'peek']) {
        for (const fill of [0, 2]) {
          const S = conv.init(4);
          for (let i = 0; i < fill; i++) run(conv.ops[impl.valueOp], S, String(i));
          const { steps, result } = run(conv.ops[k], S);
          const framed = steps.filter((s) => s.frame);
          assert.ok(framed.length >= 2, `${key}/${k}: callee steps are shown`);
          assert.ok(framed.every((s) => s.frame === 'isEmpty' && ['if', 'if2'].includes(s.from)));
          // The first call sits between two visits to the calling line, and the check follows it.
          const first = steps.findIndex((s) => s.frame);
          let end = first;
          while (steps[end] && steps[end].frame) end++;
          assert.equal(steps[first - 1].line, 'if');
          assert.equal(steps[end].line, 'if');
          assert.equal(Boolean(result.error), fill === 0);
        }
      }
    }
  }
});

test('the listings for removing and peeking contain a call to is_empty', () => {
  const text = (op, lang, style) => listing(op, lang, style).map((l) => l.text).join('\n');
  for (const { impl } of arrayImplementations()) {
    const conv = Object.values(impl.conventions)[0];
    for (const k of [names(impl).take, 'peek']) {
      assert.match(text(conv.ops[k], 'py', 'oop'), /if self\.is_empty\(\):/);
      assert.match(text(conv.ops[k], 'py', 'proc'), /if is_empty\(\):/);
      assert.match(text(conv.ops[k], 'ocr', 'oop'), /if isEmpty\(\) then/);
    }
  }
});

test('pushing and enqueuing call isFull() as a step-through frame', () => {
  for (const { impl } of arrayImplementations()) {
    for (const conv of Object.values(impl.conventions)) {
      for (const fill of [0, 4]) {                       // not full, then full (size 4)
        const S = conv.init(4);
        for (let i = 0; i < fill; i++) run(conv.ops[impl.valueOp], S, String(i));
        const { steps, result } = run(conv.ops[impl.valueOp], S, 'v');
        const framed = steps.filter((s) => s.frame);
        assert.ok(framed.length >= 2, `${impl.valueOp}: callee steps are shown`);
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
  for (const { impl } of arrayImplementations()) {
    for (const conv of Object.values(impl.conventions)) {
      const op = conv.ops[impl.valueOp];
      assert.match(text(op, 'py', 'oop'), /if self\.is_full\(\):/);
      assert.match(text(op, 'py', 'proc'), /if is_full\(\):/);
      assert.match(text(op, 'ocr', 'oop'), /if isFull\(\) then/);
    }
  }
});

test('operations are deterministic: replaying one from a copy of its starting state gives identical steps and state', () => {
  // Stepping back works by replaying an operation from the state it started in.
  for (const { key, impl } of arrayImplementations()) {
    const n = names(impl);
    for (const [cid, conv] of Object.entries(impl.conventions)) {
      const next = rng(99);
      const S = conv.init(4);
      for (let i = 0; i < 200; i++) {
        const r = next();
        const op = r < 0.45 ? n.add : r < 0.8 ? n.take : ['peek', 'isEmpty', 'isFull'][Math.floor(next() * 3)];
        const arg = op === n.add ? String(Math.floor(next() * 99)) : undefined;
        const copy = structuredClone(S);
        const first = run(conv.ops[op], S, arg);
        const again = run(conv.ops[op], copy, arg);
        assert.deepEqual(again.steps, first.steps, `${key}/${cid}/${op}: steps differ on replay`);
        assert.deepEqual(again.result, first.result);
        assert.deepEqual(copy, S, `${key}/${cid}/${op}: final state differs on replay`);
      }
    }
  }
});

test('pop and dequeue declare the local variable value, push and enqueue take it as a parameter', () => {
  for (const { impl } of arrayImplementations()) {
    const n = names(impl);
    assert.deepEqual(impl.opMeta[n.take].locals, ['value']);
    assert.deepEqual(impl.opMeta[n.add].params, ['value']);
  }
});


/* ---------- linked stack ---------- */
const linkedStack = structures.stack.implementations.linked;
const lconv = linkedStack.conventions.default;
const chainOf = (S) => { const out = []; for (let id = S.head; id !== null; id = S.nodes[id].next) out.push(S.nodes[id].data); return out; };

test('linked stack matches a reference model over random operations (no maximum size)', () => {
  const next = rng(4242);
  const S = lconv.init(6);
  const ref = [];
  for (let step = 0; step < 600; step++) {
    const r = next();
    if (r < 0.45) {
      const v = String(Math.floor(next() * 99) + 1);
      assert.ok(!run(lconv.ops.push, S, v).result.error);
      ref.push(v);
    } else if (r < 0.75) {
      const { result } = run(lconv.ops.pop, S);
      if (ref.length === 0) assert.ok(result.error); else assert.equal(result.ret, ref.pop());
    } else if (r < 0.9) {
      const { result } = run(lconv.ops.peek, S);
      if (ref.length === 0) assert.ok(result.error); else assert.equal(result.ret, ref[ref.length - 1]);
    } else {
      assert.equal(run(lconv.ops.isEmpty, S).result.ret, ref.length === 0);
    }
    assert.deepEqual(chainOf(S).reverse(), ref, `list after step ${step}`);
  }
});

test('linked stack: push links the new node to the old head before moving head; pop leaves the old node unlinked', () => {
  const S = lconv.init(6);
  run(lconv.ops.push, S, 'a');
  const all = run(lconv.ops.push, S, 'b').steps;
  const steps = all.filter((s) => !s.frame).map((s) => s.line).filter((l, i, a) => l !== a[i - 1]);
  assert.deepEqual(steps, ['def', 'new', 'link', 'sethead']);
  const ctor = all.filter((s) => s.frame);
  assert.deepEqual(ctor.map((s) => s.line), ['def', 'data', 'next'], 'the Node constructor runs as a call frame');
  assert.ok(ctor.every((s) => s.frame === 'nodeInit' && s.from === 'new' && s.args.length === 1 && s.args[0] === 'b'));
  const lines = (lang, style) => listing(lconv.ops.nodeInit, lang, style).map((l) => l.text);
  assert.deepEqual(lines('py', 'proc'), ['def __init__(self, data):', 'self.data = data', 'self.next = None']);
  assert.deepEqual(lines('ocr', 'oop'), ['public procedure new(pData)', 'data = pData', 'next = null', 'endprocedure']);
  assert.deepEqual(lines('ocr', 'proc')[0], 'public procedure new(pData)');
  run(lconv.ops.pop, S);
  assert.deepEqual(chainOf(S), ['a']);
  assert.equal(Object.keys(S.nodes).length, 2, 'the popped node is kept (drawn faded) until the next operation');
  run(lconv.ops.push, S, 'c');
  assert.equal(Object.keys(S.nodes).length, 2, 'and tidied away when the next push starts');
});

test('linked stack: highlighted lines exist in every language and style, and pop/peek call isEmpty()', () => {
  for (const lang of ['py', 'ocr']) {
    for (const style of ['oop', 'proc']) {
      for (const [op, def] of Object.entries(lconv.ops)) {
        const ids = new Set(listing(def, lang, style).map((l) => l.id));
        for (const fill of [0, 3]) {
          const S = lconv.init(5);
          for (let i = 0; i < fill; i++) run(lconv.ops.push, S, String(i));
          for (const s of run(def, S, 'v').steps) {
            const known = s.frame ? new Set(listing(lconv.ops[s.frame], lang, style).map((l) => l.id)) : ids;
            assert.ok(known.has(s.line), `${op}/${lang}/${style}: no line "${s.line}"`);
          }
        }
      }
    }
  }
  for (const k of ['pop', 'peek']) {
    const text = listing(lconv.ops[k], 'py', 'oop').map((l) => l.text).join('\n');
    assert.match(text, /if self\.is_empty\(\):/);
    const framed = run(lconv.ops[k], lconv.init(3)).steps.filter((s) => s.frame);
    assert.ok(framed.length >= 2 && framed.every((s) => s.frame === 'isEmpty'));
  }
  assert.equal(lconv.ops.isFull, undefined, 'no isFull() on a linked stack');
});

test('linked stack: the listings use head and next as the code writes them', () => {
  const text = (op, lang, style) => listing(lconv.ops[op], lang, style).map((l) => l.text).join('\n');
  assert.match(text('push', 'py', 'oop'), /new_node = Node\(value\)\n\s*new_node\.next = self\.head\n\s*self\.head = new_node/);
  assert.match(text('push', 'ocr', 'oop'), /newNode = new Node\(value\)\n\s*newNode\.next = head\n\s*head = newNode/);
  assert.match(text('pop', 'py', 'proc'), /global head/);
  assert.match(text('isEmpty', 'ocr', 'proc'), /return head == null/);
});

test('linked stack is deterministic, and its outcome messages do not mention the implementation', () => {
  const next = rng(7);
  const S = lconv.init(4);
  const leaks = /\.next|\.data|head =|\bself\b/;
  for (let i = 0; i < 200; i++) {
    const r = next();
    const op = r < 0.5 ? 'push' : r < 0.8 ? 'pop' : ['peek', 'isEmpty'][Math.floor(next() * 2)];
    const arg = op === 'push' ? String(Math.floor(next() * 99)) : undefined;
    const copy = structuredClone(S);
    const first = run(lconv.ops[op], S, arg);
    const again = run(lconv.ops[op], copy, arg);
    assert.deepEqual(again.steps, first.steps);
    assert.deepEqual(copy, S);
    assert.ok(!leaks.test(first.result.msg), first.result.msg);
  }
});


/* ---------- linked queue ---------- */
const linkedQueue = structures.queue.implementations.linked;
const qconv = linkedQueue.conventions.default;
const qchain = (S) => { const out = []; for (let id = S.head; id !== null; id = S.nodes[id].next) out.push(id); return out; };

test('linked queue matches a reference model, and tail always points at the last node (or nothing when empty)', () => {
  const next = rng(31337);
  const S = qconv.init(6);
  const ref = [];
  for (let step = 0; step < 800; step++) {
    const r = next();
    if (r < 0.45) {
      const v = String(Math.floor(next() * 99) + 1);
      assert.ok(!run(qconv.ops.enqueue, S, v).result.error);
      ref.push(v);
    } else if (r < 0.75) {
      const { result } = run(qconv.ops.dequeue, S);
      if (ref.length === 0) assert.ok(result.error); else assert.equal(result.ret, ref.shift());
    } else if (r < 0.9) {
      const { result } = run(qconv.ops.peek, S);
      if (ref.length === 0) assert.ok(result.error); else assert.equal(result.ret, ref[0]);
    } else {
      assert.equal(run(qconv.ops.isEmpty, S).result.ret, ref.length === 0);
    }
    const ids = qchain(S);
    assert.deepEqual(ids.map((id) => S.nodes[id].data), ref, `list after step ${step}`);
    assert.equal(S.tail, ids.length ? ids[ids.length - 1] : null, `tail after step ${step}`);
    if (ids.length) assert.equal(S.nodes[S.tail].next, null, 'the last node links to nothing');
  }
});

test('linked queue: enqueue calls the Node constructor and is_empty() as frames, and takes different branches', () => {
  const S = qconv.init(6);
  const first = run(qconv.ops.enqueue, S, 'a').steps;
  const second = run(qconv.ops.enqueue, S, 'b').steps;
  const callers = (steps) => steps.filter((s) => !s.frame).map((s) => s.line).filter((l, i, a) => l !== a[i - 1]);
  assert.deepEqual(callers(first), ['def', 'new', 'if', 'sethead', 'settail'], 'an empty queue sets head');
  assert.deepEqual(callers(second), ['def', 'new', 'if', 'link', 'settail'], 'otherwise it links after tail');
  assert.deepEqual([...new Set(second.filter((s) => s.frame).map((s) => s.frame))], ['nodeInit', 'isEmpty']);
  assert.equal(qconv.ops.isFull, undefined, 'no isFull() on a linked queue');
});

test('linked queue: dequeueing the last item clears tail as well as head', () => {
  const S = qconv.init(6);
  run(qconv.ops.enqueue, S, 'a');
  run(qconv.ops.enqueue, S, 'b');
  const one = run(qconv.ops.dequeue, S).steps.map((s) => s.line);
  assert.ok(!one.includes('cleartail'), 'not when the queue still has items');
  const last = run(qconv.ops.dequeue, S).steps.map((s) => s.line);
  assert.ok(last.includes('cleartail'));
  assert.equal(S.head, null);
  assert.equal(S.tail, null);
});

test('linked queue: highlighted lines exist in every language and style; listings read as the code', () => {
  for (const lang of ['py', 'ocr']) {
    for (const style of ['oop', 'proc']) {
      for (const [op, def] of Object.entries(qconv.ops)) {
        const ids = new Set(listing(def, lang, style).map((l) => l.id));
        for (const fill of [0, 1, 3]) {
          const S = qconv.init(5);
          for (let i = 0; i < fill; i++) run(qconv.ops.enqueue, S, String(i));
          for (const s of run(def, S, 'v').steps) {
            const known = s.frame ? new Set(listing(qconv.ops[s.frame], lang, style).map((l) => l.id)) : ids;
            assert.ok(known.has(s.line), `${op}/${lang}/${style}: no line "${s.line}"`);
            if (s.frame) assert.ok(ids.has(s.from), `${op} has no calling line "${s.from}"`);
          }
        }
      }
    }
  }
  const text = (op, lang, style) => listing(qconv.ops[op], lang, style).map((l) => l.text).join('\n');
  assert.match(text('enqueue', 'py', 'oop'), /if self\.is_empty\(\):\n\s*self\.head = new_node\nelse:\n\s*self\.tail\.next = new_node\n\s*self\.tail = new_node/);
  assert.match(text('dequeue', 'ocr', 'proc'), /if head == null then\n\s*tail = null\nendif/);
  assert.match(text('enqueue', 'py', 'proc'), /global head, tail/);
});

test('linked queue is deterministic, and its outcome messages do not mention the implementation', () => {
  const next = rng(11);
  const S = qconv.init(4);
  const leaks = /\.next|\.data|head =|tail =|\bself\b/;
  for (let i = 0; i < 200; i++) {
    const r = next();
    const op = r < 0.5 ? 'enqueue' : r < 0.8 ? 'dequeue' : ['peek', 'isEmpty'][Math.floor(next() * 2)];
    const arg = op === 'enqueue' ? String(Math.floor(next() * 99)) : undefined;
    const copy = structuredClone(S);
    const first = run(qconv.ops[op], S, arg);
    const again = run(qconv.ops[op], copy, arg);
    assert.deepEqual(again.steps, first.steps);
    assert.deepEqual(copy, S);
    assert.ok(!leaks.test(first.result.msg), first.result.msg);
  }
});

/* ---------- binary search tree ---------- */
const tree = structures.tree.implementations.bst;
const tconv = tree.conventions.default;
const MAX_DEPTH = tree.maxDepth;

/** The obvious JS binary search tree: duplicates go right, and nothing may sit below depth MAX_DEPTH. */
class RefTree {
  constructor() { this.root = null; }
  insert(v) {
    const node = { v, left: null, right: null };
    if (!this.root) { this.root = node; return true; }
    let cur = this.root, depth = 0;
    for (;;) {
      const side = Number(v) < Number(cur.v) ? 'left' : 'right';
      if (!cur[side]) { if (depth + 1 > MAX_DEPTH) return false; cur[side] = node; return true; }
      cur = cur[side]; depth++;
    }
  }
  has(v) { for (let c = this.root; c; c = Number(v) < Number(c.v) ? c.left : c.right) if (Number(c.v) === Number(v)) return true; return false; }
  order(kind) {
    const out = [];
    const go = (n) => { if (!n) return; if (kind === 'pre') out.push(n.v); go(n.left); if (kind === 'in') out.push(n.v); go(n.right); if (kind === 'post') out.push(n.v); };
    go(this.root);
    return out;
  }
}
const runTop = (S, key, arg) => run(tconv.ops[key], S, key === 'preOrder' || key === 'inOrder' || key === 'postOrder' ? S.root : arg);

test('binary tree matches a reference model: insert, search and the three traversals', () => {
  const next = rng(2024);
  for (let round = 0; round < 6; round++) {
    const S = tconv.init(6);
    const ref = new RefTree();
    for (let step = 0; step < 120; step++) {
      const r = next();
      if (r < 0.5) {
        const v = String(Math.floor(next() * (round % 2 ? 30 : 99)) + 1);
        const ok = ref.insert(v);
        const { result } = run(tconv.ops.insert, S, v);
        assert.equal(!result.error, ok, `insert ${v}, round ${round}, step ${step}`);
      } else if (r < 0.7) {
        const v = String(Math.floor(next() * 40) + 1);
        assert.equal(run(tconv.ops.search, S, v).result.ret, ref.has(v), `search ${v}`);
      } else {
        const [key, kind] = [['preOrder', 'pre'], ['inOrder', 'in'], ['postOrder', 'post']][Math.floor(next() * 3)];
        const { result } = runTop(S, key);
        const expected = ref.order(kind);
        assert.equal(told(result, S), expected.length ? `${{ pre: 'Pre-order', in: 'In-order', post: 'Post-order' }[kind]}: ${expected.join(', ')}` : 'The tree is empty, so there is nothing to output.');
        assert.deepEqual(S.output, expected);
      }
    }
  }
});

test('binary tree: the iterative traversals give the same output as the recursive ones, and need no call frames', () => {
  const next = rng(77);
  for (let round = 0; round < 8; round++) {
    const S = tconv.init(6);
    for (let i = 0; i < 25; i++) run(tconv.ops.insert, S, String(Math.floor(next() * 60) + 1));
    for (const key of ['preOrder', 'inOrder', 'postOrder']) {
      const a = told(runTop(S, key).result, S);
      const { steps, result } = runTop(S, key + 'Iter');
      assert.equal(told(result, S), a, key);
      assert.ok(steps.every((st) => !st.frames), 'no nested frames');
    }
  }
  const S = tconv.init(6);
  assert.match(runTop(S, 'inOrderIter').result.msg, /empty/);
  assert.match(runTop(S, 'postOrderIter').result.msg, /empty/);
  assert.match(runTop(S, 'preOrderIter').result.msg, /empty/);
});

test('binary tree: in-order gives sorted values, and a tree that is seven levels deep refuses an eighth', () => {
  const S = tconv.init(6);
  for (const v of ['1', '2', '3', '4', '5', '6', '7']) assert.ok(!run(tconv.ops.insert, S, v).result.error);   // a chain: seven levels
  const refused = run(tconv.ops.insert, S, '8').result;
  assert.ok(refused.error);
  assert.match(refused.msg, /seven levels/);
  runTop(S, 'inOrder');
  assert.deepEqual(S.output, ['1', '2', '3', '4', '5', '6', '7'], 'the refused node left no trace');
  assert.equal(Object.keys(S.nodes).length, 7, 'the refused node is thrown away');
  runTop(S, 'preOrder');
  assert.equal(S.fresh, null);
});

test('binary tree: traversals are recursive call frames that nest as deep as the tree', () => {
  const S = tconv.init(6);
  for (const v of ['50', '30', '70', '20']) run(tconv.ops.insert, S, v);
  const { steps } = runTop(S, 'inOrder');
  const deepest = Math.max(...steps.map((s) => (s.frames || []).length));
  assert.equal(deepest, 3, 'below the top-level call on the root: 30, then 20, then the empty place under 20');
  for (const s of steps) {
    if (!s.frames) continue;
    assert.equal(s.frame, s.frames[s.frames.length - 1].frame);
    assert.equal(s.from, s.frames[s.frames.length - 1].from);
    assert.ok(s.frames.every((f) => f.frame === 'inOrder' && ['left', 'right'].includes(f.from) && f.args.length === 1));
  }
  // the first frame's argument is the node, shown as the code would show it
  assert.deepEqual(steps.find((s) => s.frames && s.frames.length === 1).args, ['Node(30)']);
  assert.deepEqual(S.output, ['20', '30', '50', '70']);
});

test('binary tree: the three traversals differ only in where the output step falls', () => {
  const S = tconv.init(6);
  for (const v of ['2', '1', '3']) run(tconv.ops.insert, S, v);
  const order = (key) => runTop(S, key).steps.filter((s) => !s.frames && s.line !== 'def').map((s) => s.line).filter((l, i, a) => l !== a[i - 1]);
  assert.deepEqual(order('preOrder'), ['if', 'print', 'left', 'right']);
  assert.deepEqual(order('inOrder'), ['if', 'left', 'print', 'right']);
  assert.deepEqual(order('postOrder'), ['if', 'left', 'right', 'print']);
});

test('binary tree: highlighted lines exist in every language and style, and the listings read as the code', () => {
  for (const lang of ['py', 'ocr']) {
    for (const style of ['oop', 'proc']) {
      for (const [op, def] of Object.entries(tconv.ops)) {
        const ids = new Set(listing(def, lang, style).map((l) => l.id));
        for (const fill of [[], ['5'], ['5', '3', '8', '1', '4']]) {
          const S = tconv.init(5);
          for (const v of fill) run(tconv.ops.insert, S, v);
          for (const arg of ['4', '9']) {
            const a = ['preOrder', 'inOrder', 'postOrder'].includes(op) ? S.root : arg;
            const steps = run(def, structuredClone(S), a).steps;
            const parent = (s) => (s.frames.length > 1 ? s.frames[s.frames.length - 2].frame : op);
            for (const s of steps) {
              const known = s.frame ? new Set(listing(tconv.ops[s.frame], lang, style).map((l) => l.id)) : ids;
              assert.ok(known.has(s.line), `${op}/${lang}/${style}: no line "${s.line}"`);
              if (s.frame) assert.ok(new Set(listing(tconv.ops[parent(s)], lang, style).map((l) => l.id)).has(s.from), `${op}: no calling line "${s.from}"`);
            }
          }
        }
      }
    }
  }
  const text = (op, lang, style) => listing(tconv.ops[op], lang, style).map((l) => l.text).join('\n');
  assert.match(text('inOrder', 'py', 'oop'), /def in_order\(self, node\):\n\s*if node is not None:\n\s*self\.in_order\(node\.left\)\n\s*print\(node\.data\)\n\s*self\.in_order\(node\.right\)/);
  assert.match(text('postOrder', 'ocr', 'proc'), /^procedure postOrder\(node\)\n\s*if node != null then\n\s*postOrder\(node\.left\)\n\s*postOrder\(node\.right\)\n\s*print\(node\.data\)\n\s*endif\nendprocedure/);
  assert.match(text('insert', 'py', 'proc'), /global root/);
  assert.match(text('insert', 'ocr', 'oop'), /while placed == false/);
  assert.match(text('search', 'py', 'oop'), /elif value < current\.data:/);
  assert.match(text('nodeInit', 'py', 'proc'), /def __init__\(self, data\):/);
});

test('binary tree is deterministic, and its outcome messages do not mention the implementation', () => {
  const next = rng(5);
  const S = tconv.init(4);
  const leaks = /\.left|\.right|\.data|root =|\bself\b/;
  for (let i = 0; i < 150; i++) {
    const r = next();
    const op = r < 0.5 ? 'insert' : r < 0.7 ? 'search' : ['preOrder', 'inOrder', 'postOrder'][Math.floor(next() * 3)];
    const arg = op === 'insert' || op === 'search' ? String(Math.floor(next() * 60)) : S.root;
    const copy = structuredClone(S);
    const first = run(tconv.ops[op], S, arg);
    const again = run(tconv.ops[op], copy, arg);
    assert.deepEqual(again.steps, first.steps);
    assert.deepEqual(copy, S);
    assert.ok(!leaks.test(first.result.msg), first.result.msg);
  }
});

/* ---------- binary tree stored in an array ---------- */
const aconv = structures.tree.implementations.bstarray.conventions.default;
const aTop = (S, key) => run(aconv.ops[key], S, ['preOrder', 'inOrder', 'postOrder'].includes(key) ? 0 : undefined);

test('array binary tree matches the node-based tree and the reference model, recursive and iterative', () => {
  const next = rng(99);
  for (let round = 0; round < 6; round++) {
    const S = aconv.init();
    const ref = new RefTree();
    for (let step = 0; step < 100; step++) {
      const r = next();
      if (r < 0.5) {
        const v = String(Math.floor(next() * (round % 2 ? 30 : 99)) + 1);
        const ok = ref.insert(v);
        const { result } = run(aconv.ops.insert, S, v);
        assert.equal(!result.error, ok, `insert ${v}`);
      } else if (r < 0.7) {
        const v = String(Math.floor(next() * 40) + 1);
        assert.equal(run(aconv.ops.search, S, v).result.ret, ref.has(v), `search ${v}`);
      } else {
        for (const [key, kind] of [['preOrder', 'pre'], ['inOrder', 'in'], ['postOrder', 'post']]) {
          const expected = ref.order(kind);
          for (const k of [key, key + 'Iter']) {
            const { steps } = aTop(S, k);
            assert.deepEqual(S.output, expected, k);
            assert.equal(steps.some((s) => s.frames), k === key && expected.length > 0 ? true : false, `${k} frames`);
          }
        }
      }
    }
  }
});

test('array binary tree: values sit at 2i+1 and 2i+2, it grows when a level is needed, and stops at seven levels', () => {
  const S = aconv.init();
  assert.equal(S.size, 31, 'it starts with room for five levels');
  for (const v of ['50', '30', '70', '20', '40']) run(aconv.ops.insert, S, v);
  assert.deepEqual(S.items.slice(0, 5), ['50', '30', '70', '20', '40']);
  assert.equal(S.size, 31, 'an ordinary tree never makes it grow');
  const T = aconv.init();
  for (const v of ['1', '2', '3', '4', '5']) run(aconv.ops.insert, T, v);
  assert.equal(T.size, 31);
  const grown = run(aconv.ops.insert, T, '6');             // the sixth level needs index 31
  assert.equal(T.size, 63);
  assert.equal(T.items.length, 63);
  assert.deepEqual([0, 2, 6, 14, 30, 62].map((i) => T.items[i]), ['1', '2', '3', '4', '5', '6'], 'the values are where they were, and 6 is at the new index 62');
  assert.ok(grown.steps.some((s) => s.frame === 'grow'), 'growing runs as a call frame');
  assert.ok(grown.steps.filter((s) => s.line === 'copy' && s.frame === 'grow').length >= 31, 'every slot is copied');
  run(aconv.ops.insert, T, '7');
  assert.equal(T.size, 127);
  const refused = run(aconv.ops.insert, T, '8');
  assert.ok(refused.result.error);
  assert.ok(refused.steps.some((s) => s.error));
  assert.equal(T.size, 127, 'it does not grow beyond seven levels');
  assert.equal(T.items.filter((x) => x !== null).length, 7);
});

test('array binary tree: highlighted lines exist in every language and style', () => {
  for (const lang of ['py', 'ocr']) {
    for (const style of ['oop', 'proc']) {
      for (const [op, def] of Object.entries(aconv.ops)) {
        const ids = new Set(listing(def, lang, style).map((l) => l.id));
        for (const fill of [[], ['50', '30', '70', '20', '60']]) {
          const S = aconv.init();
          for (const v of fill) run(aconv.ops.insert, S, v);
          const arg = op === 'insert' || op === 'search' ? '60' : ['preOrder', 'inOrder', 'postOrder'].includes(op) ? 0 : undefined;
          for (const s of run(def, S, arg).steps) {
            const known = s.frame ? new Set(listing(aconv.ops[s.frame], lang, style).map((l) => l.id)) : ids;
            assert.ok(known.has(s.line), `${op}/${lang}/${style}: no line "${s.line}"`);
          }
        }
      }
    }
  }
  const text = (op, lang, style) => listing(aconv.ops[op], lang, style).map((l) => l.text).join('\n');
  assert.match(text('insert', 'py', 'oop'), /while self\.items\[index\] is not None:/);
  assert.match(text('inOrder', 'ocr', 'proc'), /inOrder\(2 \* index \+ 1\)/);
});

/* ---------- delete (both tree implementations) ---------- */
test('binary tree delete keeps the tree a valid search tree, in both implementations', () => {
  for (const [name, c, top] of [['objects', tconv, (S, k) => runTop(S, k)], ['array', aconv, aTop]]) {
    const next = rng(31337);
    for (let round = 0; round < 8; round++) {
      const S = c.init(6);
      let model = [];
      for (let step = 0; step < 120; step++) {
        const v = String(Math.floor(next() * 25) + 1);
        const r = next();
        if (r < 0.5) {
          const { result } = run(c.ops.insert, S, v);
          if (!result.error) model.push(Number(v));
        } else {
          const { result } = run(c.ops.delete, S, v);
          const at = model.indexOf(Number(v));
          assert.equal(result.ret, at >= 0, `${name}: delete ${v} returns whether it was there`);
          if (at >= 0) model.splice(at, 1);
          top(S, 'inOrder');
          assert.deepEqual(S.output.map(Number), [...model].sort((a, b) => a - b), `${name}: in-order after delete ${v}`);
          for (const m of new Set(model)) assert.ok(run(c.ops.search, S, String(m)).result.ret, `${name}: ${m} can still be found`);
        }
      }
    }
  }
});

test('binary tree delete: the three cases do what the listing says', () => {
  const S = tconv.init(6);
  for (const v of ['50', '30', '70', '20', '40', '60', '80']) run(tconv.ops.insert, S, v);
  run(tconv.ops.delete, S, '20');                                   // a leaf
  assert.equal(S.nodes[S.nodes[S.root].left].left, null);
  run(tconv.ops.delete, S, '30');                                   // one child: 40 takes its place
  assert.equal(S.nodes[S.nodes[S.root].left].data, '40');
  const { steps } = run(tconv.ops.delete, S, '50');                 // the root, two children: successor is 60
  assert.ok(steps.some((s) => s.line === 'copy'));
  assert.equal(S.nodes[S.root].data, '60');
  assert.match(run(tconv.ops.delete, S, '99').result.msg, /not in the tree/);

  const A = aconv.init();
  for (const v of ['50', '30', '70', '20', '40', '60', '80']) run(aconv.ops.insert, A, v);
  run(aconv.ops.delete, A, '50');
  assert.equal(A.items[0], '60');
  assert.equal(A.items[5], null, 'the old slot of 60 is emptied');
});

/* ---------- binary tree stored as an adjacency matrix ---------- */
const mconv = structures.tree.implementations.bstmatrix.conventions.default;
const mArg = (S, key) => (['preOrder', 'inOrder', 'postOrder'].includes(key) ? S.root : undefined);
const mTop = (S, key) => run(mconv.ops[key], S, mArg(S, key));

test('matrix binary tree matches the reference model: insert, search, delete and every traversal', () => {
  const next = rng(4242);
  for (let round = 0; round < 6; round++) {
    const S = mconv.init();
    let model = [];
    for (let step = 0; step < 90; step++) {
      const v = String(Math.floor(next() * 30) + 1);
      const r = next();
      if (r < 0.45) {
        const { result } = run(mconv.ops.insert, S, v);
        if (model.length < S.size) { assert.ok(!result.error, `insert ${v}`); model.push(Number(v)); } else assert.ok(result.error);
      } else if (r < 0.6) {
        assert.equal(run(mconv.ops.search, S, v).result.ret, model.includes(Number(v)), `search ${v}`);
      } else if (r < 0.8) {
        const at = model.indexOf(Number(v));
        assert.equal(run(mconv.ops.delete, S, v).result.ret, at >= 0, `delete ${v}`);
        if (at >= 0) model.splice(at, 1);
      } else {
        const sorted = [...model].sort((a, b) => a - b);
        for (const k of ['inOrder', 'inOrderIter']) { mTop(S, k); assert.deepEqual(S.output.map(Number), sorted, k); }
        mTop(S, 'preOrder'); const pre = [...S.output];
        mTop(S, 'preOrderIter'); assert.deepEqual(S.output, pre, 'pre-order matches');
        mTop(S, 'postOrder'); const post = [...S.output];
        mTop(S, 'postOrderIter'); assert.deepEqual(S.output, post, 'post-order matches');
        assert.equal(pre.length, model.length);
      }
    }
  }
});

test('matrix binary tree: edges are 1s from parent to child, the root is the first node, and a full matrix raises', () => {
  const S = mconv.init();
  for (const v of ['50', '30', '70']) run(mconv.ops.insert, S, v);
  assert.equal(S.root, 0);
  assert.equal(S.matrix[0][1], 1);
  assert.equal(S.matrix[0][2], 1);
  assert.equal(S.matrix.flat().filter((x) => x === 1).length, 2);
  run(mconv.ops.delete, S, '30');
  assert.equal(S.matrix[0][1], 0);
  assert.equal(S.values[1], null);
  run(mconv.ops.insert, S, '20');                           // reuses the freed node number 1
  assert.equal(S.values[1], '20');
  const T = mconv.init();
  for (let i = 0; i < T.size; i++) assert.ok(!run(mconv.ops.insert, T, String(i)).result.error);
  const { result, steps } = run(mconv.ops.insert, T, '99');
  assert.ok(result.error && steps.some((s) => s.error));
  assert.equal(T.values.filter((x) => x !== null).length, T.size);
});

test('matrix binary tree: highlighted lines exist in every language and style, and child() runs as a call frame', () => {
  for (const lang of ['py', 'ocr']) {
    for (const style of ['oop', 'proc']) {
      for (const [op, def] of Object.entries(mconv.ops)) {
        if (op === 'child') continue;
        const ids = new Set(listing(def, lang, style).map((l) => l.id));
        for (const fill of [[], ['5'], ['5', '3', '8', '1', '4']]) {
          const S = mconv.init();
          for (const v of fill) run(mconv.ops.insert, S, v);
          for (const arg of ['4', '9']) {
            const a = ['preOrder', 'inOrder', 'postOrder'].includes(op) ? S.root : arg;
            const steps = run(def, structuredClone(S), a).steps;
            const parent = (s) => (s.frames.length > 1 ? s.frames[s.frames.length - 2].frame : op);
            for (const s of steps) {
              const known = s.frame ? new Set(listing(mconv.ops[s.frame], lang, style).map((l) => l.id)) : ids;
              assert.ok(known.has(s.line), `${op}/${lang}/${style}: no line "${s.line}"`);
              if (s.frame) assert.ok(new Set(listing(mconv.ops[parent(s)], lang, style).map((l) => l.id)).has(s.from), `${op}: no calling line "${s.from}"`);
            }
          }
        }
      }
    }
  }
  const S = mconv.init();
  for (const v of ['5', '3', '8']) run(mconv.ops.insert, S, v);
  assert.ok(run(mconv.ops.search, S, '8').steps.some((s) => s.frame === 'child'));
  const text = (op, lang, style) => listing(mconv.ops[op], lang, style).map((l) => l.text).join('\n');
  assert.match(text('child', 'py', 'oop'), /if self\.matrix\[node\]\[column\] == 1 and \(self\.values\[column\] < self\.values\[node\]\) == go_left:/);
  assert.match(text('insert', 'ocr', 'proc'), /matrix\[current, node\] = 1/);
});

/* ---------- call frames: their own variables, and exceptions ---------- */
test('a called function gets its own local variables, which travel with its frame', () => {
  function* callee(L) { L.x = 1; yield { line: 'a', msg: '' }; L.x = 2; yield { line: 'b', msg: '' }; return { msg: '', ret: L.x }; }
  function* caller(S, L) { L.mine = 'kept'; const r = yield* call('c', 'f', (CL) => callee(CL)); L.got = r; return { msg: '' }; }
  const { steps, L } = run({ gen: caller }, {}, undefined);
  assert.deepEqual(Object.keys(L).sort(), ['got', 'mine'], 'nothing leaks into the caller');
  assert.equal(L.got, 2);
  assert.equal(steps[0].frames[0].locals, steps[1].frames[0].locals, 'one object per call');
  assert.equal(steps[1].frames[0].locals.x, 2);
});

test('an exception raised in a nested call unwinds every frame and ends the operation', () => {
  let after = false;
  function* inner() { yield { line: 'r', msg: 'raise', error: true }; throw raise('Boom', 'It went boom.'); }
  function* middle() { yield* call('m', 'inner', inner()); after = true; return { msg: '' }; }
  function* outer(S, L) { yield* call('o', 'middle', middle()); after = true; return { msg: 'finished' }; }
  const { steps, result } = run({ gen: outer }, {}, undefined);
  assert.equal(after, false, 'no code after the raise runs, at any level');
  assert.deepEqual(result, { msg: 'It went boom.', error: true, raised: 'Boom' });
  assert.equal(steps[steps.length - 1].frames.length, 2, 'the raise step shows both open calls');
});

test('array tree: grow() keeps its variables to itself, and raising in it ends insert', () => {
  const aconv2 = structures.tree.implementations.bstarray.conventions.default;
  const T = aconv2.init();
  for (const v of ['1', '2', '3', '4', '5']) run(aconv2.ops.insert, T, v);
  const grown = run(aconv2.ops.insert, T, '6');
  assert.deepEqual(Object.keys(grown.L), ['index'], 'grow() does not write into insert()');
  const g = grown.steps.filter((s) => s.frame === 'grow');
  assert.equal(g[g.length - 1].frames[0].locals.new_size, 63);
  run(aconv2.ops.insert, T, '7');
  const refused = run(aconv2.ops.insert, T, '8');
  assert.equal(refused.result.raised, 'Tree too large');
  assert.ok(!refused.steps.some((s) => !s.frame && s.line === 'set'), 'insert does not carry on after the raise');
});

/* ---------- review items: depth limit, a full matrix, the Stack class, the root argument ---------- */
test('binary tree: a value for an eighth level is refused before insert starts, with no steps and no node made', () => {
  const S = tconv.init(6);
  for (const v of ['1', '2', '3', '4', '5', '6', '7']) run(tconv.ops.insert, S, v);
  const nextId = S.nextId;
  const { steps, result } = run(tconv.ops.insert, S, '8');
  assert.equal(steps.length, 0, 'no code line is shown for a limit of the visualiser');
  assert.ok(result.error && !result.raised);
  assert.equal(S.nextId, nextId, 'the constructor never ran');
  assert.ok(!run(tconv.ops.insert, S, '0').result.error, 'a value with room on its side is still added');
});

test('matrix binary tree: a full matrix raises an exception', () => {
  const T = mconv.init();
  for (let i = 0; i < T.size; i++) run(mconv.ops.insert, T, String(i));
  const { result, steps } = run(mconv.ops.insert, T, '99');
  assert.equal(result.raised, 'No space in the matrix');
  assert.equal(steps[steps.length - 1].line, 'raise');
});

test('trees: the setup listing shows the Stack class only when the iterative traversals are offered', () => {
  for (const impl of Object.values(structures.tree.implementations)) {
    const c = impl.conventions.default;
    for (const lang of ['py', 'ocr']) {
      for (const style of ['oop', 'proc']) {
        const rec = c.setup(lang, style, 6, { trav: 'rec' }).map((l) => l.text);
        const it = c.setup(lang, style, 6, { trav: 'iter' }).map((l) => l.text);
        assert.ok(!rec.some((t) => /class Stack/.test(t)), `${impl.id} ${lang} ${style}`);
        assert.equal(it[0], lang === 'py' ? 'class Stack:' : 'class Stack');
        assert.deepEqual(it.slice(it.length - rec.length), rec, 'the rest of the setup is unchanged');
        assert.ok(it.some((t) => /is_empty|isEmpty/.test(t)) && it.some((t) => /peek/.test(t)));
      }
    }
  }
});

test('trees: every implementation starts a traversal at its root and names it the way its code does', () => {
  const impls = structures.tree.implementations;
  const S = tconv.init(6);
  run(tconv.ops.insert, S, '50');
  assert.equal(impls.bst.rootArg.start(S), S.root);
  assert.equal(impls.bst.rootArg.arg(S, S.root), 'Node(50)');
  assert.equal(impls.bst.rootArg.arg(S, null), null);
  assert.equal(impls.bstarray.rootArg.start(aconv.init()), 0);
  const M = mconv.init();
  assert.equal(impls.bstmatrix.rootArg.start(M), null);
  run(mconv.ops.insert, M, '50');
  assert.equal(impls.bstmatrix.rootArg.start(M), 0);
  assert.equal(impls.bstmatrix.rootArg.arg(M, 0), 0);
});

test('trees: the three implementations give the same traversal output', () => {
  const values = ['50', '30', '70', '20', '40', '60', '80', '35', '65'];
  const outs = Object.values(structures.tree.implementations).map((impl) => {
    const c = impl.conventions.default;
    const S = c.init(6);
    for (const v of values) run(c.ops.insert, S, v);
    return ['preOrder', 'inOrder', 'postOrder', 'preOrderIter', 'inOrderIter', 'postOrderIter', 'breadthFirst']
      .map((k) => told(run(c.ops[k], S, impl.opMeta[k].rootArg ? impl.rootArg.start(S) : undefined).result, S));
  });
  assert.deepEqual(outs[1], outs[0]);
  assert.deepEqual(outs[2], outs[0]);
  assert.equal(outs[0][1], 'In-order: 20, 30, 35, 40, 50, 60, 65, 70, 80');
  assert.equal(outs[0][6], 'Breadth-first: 50, 30, 70, 20, 40, 60, 80, 35, 65');
});

test('trees: breadth-first visits level by level, left to right, and is offered either way', () => {
  const next = rng(31);
  for (const impl of Object.values(structures.tree.implementations)) {
    const c = impl.conventions.default;
    assert.ok(!impl.opMeta.breadthFirst.recursive && !impl.opMeta.breadthFirst.iterative, 'shown with either switch setting');
    assert.match(run(c.ops.breadthFirst, c.init(6)).result.msg, /empty/);
    for (let round = 0; round < 4; round++) {
      const S = c.init(6), vals = [];
      for (let i = 0; i < 15; i++) { const v = String(Math.floor(next() * 90) + 1); if (!run(c.ops.insert, S, v).result.error) vals.push(v); }
      // reference: a level-order walk of a BST built from the same values
      const root = { v: null }, ins = (n, v) => { if (n.v === null) { n.v = v; n.l = { v: null }; n.r = { v: null }; } else if (Number(v) < Number(n.v)) ins(n.l, v); else ins(n.r, v); };   // a repeated value goes right, as in insert
      vals.forEach((v) => ins(root, v));
      const want = [], q = [root];
      while (q.length) { const n = q.shift(); if (n.v === null) continue; want.push(n.v); q.push(n.l, n.r); }
      const { steps, result } = run(c.ops.breadthFirst, S);
      assert.equal(told(result, S), `Breadth-first: ${want.join(', ')}`, impl.id);
      assert.ok(steps.some((st) => st.line === 'deq'));
    }
  }
});

test('trees: the setup listing always has the Queue class, for breadth-first', () => {
  for (const impl of Object.values(structures.tree.implementations)) {
    for (const lang of ['py', 'ocr']) for (const trav of ['rec', 'iter']) {
      const t = impl.conventions.default.setup(lang, 'oop', 6, { trav }).map((l) => l.text);
      assert.ok(t.includes(lang === 'py' ? 'class Queue:' : 'class Queue'), `${impl.id} ${lang} ${trav}`);
      assert.ok(t.some((x) => /dequeue/.test(x)));
    }
  }
});

/* ---------- linked list ---------- */
const llist = structures.list.implementations.linked;
const lconvL = llist.conventions.default;
const lchain = (S) => { const out = []; for (let id = S.head; id !== null; id = S.nodes[id].next) out.push(S.nodes[id].data); return out; };

test('linked list matches a reference model: kept in order, delete removes one, search and traverse read it', () => {
  const next = rng(23);
  const S = lconvL.init(6);
  let ref = [];
  for (let i = 0; i < 300; i++) {
    const r = next();
    const v = String(Math.floor(next() * 30) + 1);
    if (r < 0.45) {
      run(lconvL.ops.insert, S, v);
      ref.push(Number(v)); ref.sort((a, b) => a - b);
    } else if (r < 0.7) {
      const { result } = run(lconvL.ops.delete, S, v);
      const k = ref.indexOf(Number(v));
      assert.equal(result.ret, k >= 0);
      if (k >= 0) ref.splice(k, 1);
    } else if (r < 0.9) {
      assert.equal(run(lconvL.ops.search, S, v).result.ret, ref.includes(Number(v)));
    } else {
      const { result } = run(lconvL.ops.traverse, S);
      assert.equal(told(result, S), ref.length ? `Output: ${ref.join(', ')}` : 'The list is empty, so there is nothing to output.');
    }
    assert.deepEqual(lchain(S).map(Number), ref);
  }
});

test('linked list: insert calls the Node constructor as a frame; deleting the first item moves head', () => {
  const S = lconvL.init(6);
  const { steps } = run(lconvL.ops.insert, S, '5');
  assert.ok(steps.some((s) => s.frame === 'nodeInit'));
  assert.ok(steps.some((s) => s.line === 'sethead'), 'into an empty list it becomes the head');
  assert.ok(run(lconvL.ops.insert, S, '9').steps.some((s) => s.line === 'linkc'), 'a bigger value is linked after current');
  assert.ok(run(lconvL.ops.insert, S, '1').steps.some((s) => s.line === 'sethead'), 'a smaller value goes in front');
  assert.ok(run(lconvL.ops.delete, S, '1').steps.some((s) => s.line === 'movh'));
  assert.ok(run(lconvL.ops.delete, S, '9').steps.some((s) => s.line === 'skip'));
  assert.deepEqual(lchain(S), ['5']);
  assert.equal(run(lconvL.ops.delete, lconvL.init(6), '3').result.ret, false, 'deleting from an empty list returns False');
});

test('linked list: highlighted lines exist in every language and style; listings read as the code', () => {
  for (const lang of ['py', 'ocr']) {
    for (const style of ['oop', 'proc']) {
      for (const [op, def] of Object.entries(lconvL.ops)) {
        const ids = new Set(listing(def, lang, style).map((l) => l.id));
        for (const fill of [0, 1, 4]) {
          for (const v of ['0', '2', '25', '99']) {
            const S = lconvL.init(6);
            for (let i = 0; i < fill; i++) run(lconvL.ops.insert, S, String(i * 10));
            for (const s of run(def, S, v).steps) {
              const known = s.frame ? new Set(listing(lconvL.ops[s.frame], lang, style).map((l) => l.id)) : ids;
              assert.ok(known.has(s.line), `${op}/${lang}/${style}: no line "${s.line}"`);
            }
          }
        }
      }
    }
  }
  const text = (op, lang, style) => listing(lconvL.ops[op], lang, style).map((l) => l.text).join('\n');
  assert.match(text('insert', 'py', 'oop'), /new_node\.next = current\.next\n\s*current\.next = new_node/);
  assert.match(text('delete', 'ocr', 'oop'), /current\.next = current\.next\.next/);
  assert.match(text('insert', 'py', 'proc'), /global head/);
});

test('linked list is deterministic, and its outcome messages do not mention the implementation', () => {
  const next = rng(5);
  const S = lconvL.init(6);
  const leaks = /\.next|\.data|head|current|\bself\b|node/i;
  for (let i = 0; i < 200; i++) {
    const op = ['insert', 'insert', 'delete', 'search', 'traverse'][Math.floor(next() * 5)];
    const arg = op === 'traverse' ? undefined : String(Math.floor(next() * 20));
    const copy = structuredClone(S);
    const first = run(lconvL.ops[op], S, arg);
    const again = run(lconvL.ops[op], copy, arg);
    assert.deepEqual(again.steps, first.steps);
    assert.deepEqual(copy, S);
    assert.ok(!leaks.test(first.result.msg), first.result.msg);
  }
});

/* ---------- linked list in an array, with a free list ---------- */
const alist = structures.list.implementations.array;
const aconvL = alist.conventions.default;
const achain = (S, from) => { const out = []; for (let i = from; i !== -1; i = S.pointer[i]) { out.push(i); assert.ok(out.length <= S.size, 'no loops'); } return out; };

test('array linked list matches a reference model, and every slot is on exactly one of the list and the free list', () => {
  for (const size of [3, 6, 8]) {
    const next = rng(size * 13);
    const S = aconvL.init(size);
    assert.deepEqual(achain(S, S.free), [...Array(size).keys()], 'at first every slot is free, in order');
    let ref = [];
    for (let i = 0; i < 300; i++) {
      const r = next();
      const v = String(Math.floor(next() * 20) + 1);
      if (r < 0.45) {
        const { result } = run(aconvL.ops.insert, S, v);
        if (ref.length === size) assert.equal(result.raised, 'List is full');
        else { ref.push(Number(v)); ref.sort((a, b) => a - b); }
      } else if (r < 0.75) {
        const k = ref.indexOf(Number(v));
        assert.equal(run(aconvL.ops.delete, S, v).result.ret, k >= 0);
        if (k >= 0) ref.splice(k, 1);
      } else if (r < 0.9) {
        assert.equal(run(aconvL.ops.search, S, v).result.ret, ref.includes(Number(v)));
      } else {
        assert.equal(told(run(aconvL.ops.traverse, S).result, S), ref.length ? `Output: ${ref.join(', ')}` : 'The list is empty, so there is nothing to output.');
      }
      const list = achain(S, S.start), free = achain(S, S.free);
      assert.deepEqual(list.map((j) => Number(S.data[j])), ref);
      assert.deepEqual([...list, ...free].sort((a, b) => a - b), [...Array(size).keys()], 'the two lists share out the slots');
    }
  }
});

test('array linked list: a deleted slot goes to the front of the free list and is the next one used; full raises', () => {
  const S = aconvL.init(3);
  for (const v of ['10', '20', '30']) run(aconvL.ops.insert, S, v);
  assert.equal(S.free, -1);
  const { result, steps } = run(aconvL.ops.insert, S, '40');
  assert.equal(result.raised, 'List is full');
  assert.equal(steps[steps.length - 1].line, 'raise');
  const slot = S.start;                         // 10 is in slot 0
  run(aconvL.ops.delete, S, '10');
  assert.equal(S.free, slot);
  assert.equal(S.data[slot], '10', 'the old value is left in place');
  run(aconvL.ops.insert, S, '5');
  assert.equal(S.start, slot, 'the freed slot is reused');
});

test('array linked list: highlighted lines exist in every language and style; the setup builds the free list', () => {
  for (const lang of ['py', 'ocr']) {
    for (const style of ['oop', 'proc']) {
      for (const [op, def] of Object.entries(aconvL.ops)) {
        const ids = new Set(listing(def, lang, style).map((l) => l.id));
        for (const fill of [0, 1, 4, 6]) {
          for (const v of ['0', '15', '99', '20']) {
            const S = aconvL.init(6);
            for (let i = 0; i < fill; i++) run(aconvL.ops.insert, S, String(i * 10));
            for (const s of run(def, S, v).steps) assert.ok(ids.has(s.line), `${op}/${lang}/${style}: no line "${s.line}"`);
          }
        }
      }
      const setup = aconvL.setup(lang, style, 6).map((l) => l.text).join('\n');
      assert.match(setup, lang === 'py' ? /free = 0/ : /free = 0/);
    }
  }
  assert.ok(aconvL.setup('py', 'proc', 4).some((l) => l.text === 'pointer = [1, 2, 3, -1]'));
  assert.match(listing(aconvL.ops.delete, 'py', 'proc').map((l) => l.text).join('\n'), /global start, free/);
});

test('array linked list is deterministic, and its outcome messages do not mention the implementation', () => {
  const next = rng(9);
  const S = aconvL.init(5);
  const leaks = /pointer|start|free|index|slot|current|\bself\b/i;
  for (let i = 0; i < 200; i++) {
    const op = ['insert', 'insert', 'delete', 'search', 'traverse'][Math.floor(next() * 5)];
    const arg = op === 'traverse' ? undefined : String(Math.floor(next() * 20));
    const copy = structuredClone(S);
    const first = run(aconvL.ops[op], S, arg);
    const again = run(aconvL.ops[op], copy, arg);
    assert.deepEqual(again.steps, first.steps);
    assert.deepEqual(copy, S);
    assert.ok(!leaks.test(first.result.msg), first.result.msg);
  }
});

/* ---------- hash tables ---------- */
const hashImpls = structures.hash.implementations;
const HASH_FNS = ['mod', 'fold', 'ascii'];
const hashContents = (impl, S) => (impl.id === 'probing' ? S.table.filter((v) => v !== null && v !== '#deleted') : impl.values(S)).map(String).sort();
/** A key for test number n, of the kind the hash function takes (words for the ASCII sum). */
const keyFor = (h, n) => (h === 'ascii' ? ['ab', 'ba', 'cat', 'act', 'dog', 'z', 'owl', 'yak'][n % 8] + (n >= 8 ? n : '') : h === 'fold' ? String(n * 37 + 100 * (n % 3)) : String(n));
/** The reference hash functions. */
function refHash(h, key, size) {
  if (h === 'mod') return Number(key) % size;
  if (h === 'fold') { let t = 0; for (let x = Number(key); x > 0; x = Math.floor(x / 100)) t += x % 100; return t % size; }
  return [...key].reduce((t, ch) => t + ch.charCodeAt(0), 0) % size;
}

test('hash tables match a reference model (a bag of keys) with every hash function; linear probing raises when every slot is taken', () => {
  for (const impl of Object.values(hashImpls)) {
    for (const h of HASH_FNS) {
      const c = impl.conventions[h];
      for (const size of [3, 5, 7]) {
        const next = rng(size * 7 + impl.id.length + h.length);
        const S = c.init(size);
        let ref = [];
        for (let i = 0; i < 200; i++) {
          const r = next();
          const k = keyFor(h, Math.floor(next() * 30));
          if (r < 0.45) {
            const { result } = run(c.ops.insert, S, k);
            if (impl.id === 'probing' && ref.length === size) assert.equal(result.raised, 'Table is full');
            else { assert.ok(!result.error, result.msg); ref.push(k); }
          } else if (r < 0.75) {
            const at = ref.indexOf(k);
            assert.equal(run(c.ops.delete, S, k).result.ret, at >= 0, `${impl.id} ${h} delete ${k}`);
            if (at >= 0) ref.splice(at, 1);
          } else {
            assert.equal(run(c.ops.search, S, k).result.ret, ref.includes(k), `${impl.id} ${h} search ${k}`);
          }
          assert.deepEqual(hashContents(impl, S), [...ref].sort());
        }
      }
    }
  }
});

test('hash tables: every operation calls hash_key as a frame, keys land where the hash function says, and bad keys are turned away', () => {
  for (const impl of Object.values(hashImpls)) {
    for (const h of HASH_FNS) {
      const c = impl.conventions[h];
      for (let n = 0; n < 12; n++) {
        const k = keyFor(h, n * 7 + 3), S = c.init(7);
        const { steps, result } = run(c.ops.insert, S, k);
        const hs = steps.filter((s) => s.frame === 'hashKey');
        assert.ok(hs.length > 0);
        assert.equal(result.msg, `Inserted ${k}.`);
        const at = refHash(h, k, 7);
        if (impl.id === 'probing') assert.equal(S.table[at], k, `${h} ${k}`);
        else assert.equal(S.nodes[S.table[at]].data, k, `${h} ${k}`);
        assert.match(hs[hs.length - 1].msg, new RegExp(`MOD 7 is ${at}\\. Return ${at}\\.$`));
      }
      const bad = run(c.ops.insert, c.init(7), h === 'ascii' ? 'two words' : 'cat');
      assert.equal(bad.steps.length, 0);
      assert.match(bad.result.msg, h === 'ascii' ? /single words/ : /whole numbers/);
    }
  }
  // the hash function's own variables travel with its frame, never in the caller's
  const fold = run(hashImpls.probing.conventions.fold.ops.insert, hashImpls.probing.conventions.fold.init(7), '123456');
  const last = fold.steps.filter((s) => s.frame === 'hashKey').pop();
  assert.deepEqual(last.frames[0].locals, { number: 0, total: 12 + 34 + 56 });
  // linear probing: a collision moves along (wrapping round), and a deleted slot is reused but does not stop a search
  const c = hashImpls.probing.conventions.mod;
  const S = c.init(5);
  for (const k of ['4', '9', '14']) run(c.ops.insert, S, k);
  assert.deepEqual(S.table, ['9', '14', null, null, '4']);
  run(c.ops.delete, S, '9');
  assert.equal(S.table[0], '#deleted');
  assert.equal(run(c.ops.search, S, '14').result.ret, true, 'the search goes past the DELETED slot');
  run(c.ops.insert, S, '19');
  assert.equal(S.table[0], '19', 'the DELETED slot is used again');
  // a random key suits the hash function
  for (const h of HASH_FNS) {
    const S2 = hashImpls.probing.conventions[h].init(5);
    for (let i = 0; i < 20; i++) assert.ok(!badKeyOf(S2, hashImpls.probing.randomArg(S2)));
  }
});
const badKeyOf = (S, k) => /not used/.test(run(hashImpls.probing.conventions[S.hash].ops.search, S, k).result.msg);

test('hash tables: highlighted lines exist in every language and style', () => {
  for (const impl of Object.values(hashImpls)) {
    for (const h of HASH_FNS) {
      const c = impl.conventions[h];
      for (const lang of ['py', 'ocr']) {
        for (const style of ['oop', 'proc']) {
          for (const [op, def] of Object.entries(c.ops)) {
            const ids = new Set(listing(def, lang, style).map((l) => l.id));
            for (const fill of [0, 2, 5]) {
              for (const n of [0, 5, 10, 12]) {
                const S = c.init(5);
                for (let i = 0; i < fill; i++) run(c.ops.insert, S, keyFor(h, i * 5));
                for (const s of run(def, S, keyFor(h, n)).steps) {
                  const known = s.frame ? new Set(listing(c.ops[s.frame], lang, style).map((l) => l.id)) : ids;
                  assert.ok(known.has(s.line), `${impl.id} ${h} ${op}/${lang}/${style}: no line "${s.line}"`);
                }
              }
            }
          }
          assert.ok(c.setup(lang, style, 5).length > 0);
        }
      }
    }
  }
});

test('hash tables are deterministic, and their outcome messages do not mention the implementation', () => {
  for (const impl of Object.values(hashImpls)) {
    for (const h of HASH_FNS) {
      const c = impl.conventions[h];
      const next = rng(3);
      const S = c.init(6);
      const leaks = /slot|index|hash|chain|node|probe|total|ascii|\bself\b/i;
      for (let i = 0; i < 120; i++) {
        const op = ['insert', 'insert', 'delete', 'search'][Math.floor(next() * 4)];
        const k = keyFor(h, Math.floor(next() * 20));
        const copy = structuredClone(S);
        const first = run(c.ops[op], S, k);
        const again = run(c.ops[op], copy, k);
        assert.deepEqual(again.steps, first.steps);
        assert.deepEqual(copy, S);
        assert.ok(!leaks.test(first.result.msg) && !/DELETED/.test(first.result.msg), first.result.msg);
      }
    }
  }
});

/* ---------- graph: depth-first and breadth-first ---------- */
const graphImpls = structures.graph.implementations;
const GRAPH_OPS = [['depthFirst', 'rec'], ['depthFirstIter', 'iter'], ['breadthFirst', 'bfs']];

/** Reference traversal orders, from the graph's neighbour lists. */
function refTraversal(S, start, how) {
  const seen = S.names.map(() => false), out = [];
  if (how === 'rec') {
    const go = (v) => { seen[v] = true; out.push(S.names[v]); for (const w of S.adj[v]) if (!seen[w]) go(w); };
    go(start);
  } else if (how === 'iter') {
    const st = [start];
    while (st.length) {
      const v = st.pop();
      if (seen[v]) continue;
      seen[v] = true; out.push(S.names[v]);
      for (const w of S.adj[v]) if (!seen[w]) st.push(w);
    }
  } else {
    const q = [start];
    seen[start] = true;
    while (q.length) {
      const v = q.shift();
      out.push(S.names[v]);
      for (const w of S.adj[v]) if (!seen[w]) { seen[w] = true; q.push(w); }
    }
  }
  return out;
}

test('graph: traversals match a reference in every implementation and example graph, from every start', () => {
  for (const impl of Object.values(graphImpls)) {
    for (const [gk, c] of Object.entries(impl.conventions)) {
      const names = c.init().names;
      for (let start = 0; start < names.length; start++) {
        for (const [key, how] of GRAPH_OPS) {
          const S = c.init();
          // twice, so a second traversal starts from a graph already marked visited
          for (let k = 0; k < 2; k++) {
            const { result, steps } = run(c.ops[key], S, impl.parseArg(names[start].toLowerCase(), S));
            assert.equal(result.msg, `${how === 'bfs' ? 'Breadth' : 'Depth'}-first traversal finished.`);
            assert.deepEqual(S.output, refTraversal(S, start, how), `${impl.id} ${gk} ${key} from ${names[start]}`);
            assert.equal(steps.some((s) => s.frames && s.frames.some((f) => f.frame === 'dfs')), how === 'rec' && true);
          }
        }
      }
    }
  }
  // the graph in two parts: starting in one part never reaches the other
  const S = graphImpls.adjlist.conventions.parts.init();
  run(graphImpls.adjlist.conventions.parts.ops.breadthFirst, S, 0);
  assert.deepEqual(S.output, ['A', 'B', 'C']);
  assert.deepEqual(S.visited, [true, true, true, false, false, false]);
});

test('graph: the box takes a vertex name; anything else is turned away before the code runs', () => {
  const S = graphImpls.adjlist.conventions.cycle.init();
  assert.equal(graphImpls.adjlist.parseArg('c', S), 2);
  assert.equal(graphImpls.adjlist.parseArg(' E ', S), 4);
  assert.equal(graphImpls.objects.parseArg('b', S), 'Vertex(B)');
  for (const impl of Object.values(graphImpls)) {
    const c = impl.conventions.cycle;
    for (const [key] of GRAPH_OPS) {
      const { steps, result } = run(c.ops[key], c.init(), impl.parseArg('Z', c.init()));
      assert.equal(steps.length, 0);
      assert.match(result.msg, /no vertex Z/);
    }
  }
});

test('graph: highlighted lines exist in every language and style; the setup holds the graph', () => {
  for (const impl of Object.values(graphImpls)) {
    for (const c of Object.values(impl.conventions)) {
      for (const lang of ['py', 'ocr']) {
        for (const style of ['oop', 'proc']) {
          const dfsIds = new Set(listing(c.ops.dfs, lang, style).map((l) => l.id));
          for (const [key] of GRAPH_OPS) {
            const ids = new Set(listing(c.ops[key], lang, style).map((l) => l.id));
            const S = c.init();
            for (const s of run(c.ops[key], S, impl.parseArg('A', S)).steps) {
              assert.ok((s.frame ? dfsIds : ids).has(s.line), `${impl.id} ${key}/${lang}/${style}: no line "${s.line}"`);
            }
          }
          for (const trav of ['rec', 'iter']) {
            const text = c.setup(lang, style, 6, { trav }).map((l) => l.text).join('\n');
            assert.match(text, { adjlist: /graph = \[\[/, adjmatrix: /matrix/, objects: /a\.neighbours = \[/ }[impl.id]);
            assert.equal(/class Stack/.test(text), trav === 'iter');
            assert.match(text, /class Queue/);
          }
        }
      }
    }
  }
});

test('graph traversals are deterministic and their outcome messages do not mention the implementation', () => {
  for (const impl of Object.values(graphImpls)) {
    const c = impl.conventions.directed;
    for (const [key] of GRAPH_OPS) {
      const S = c.init(), copy = c.init();
      const a = run(c.ops[key], S, impl.parseArg('B', S)), b = run(c.ops[key], copy, impl.parseArg('B', copy));
      assert.deepEqual(a.steps, b.steps);
      assert.ok(!/stack|queue|visited|dfs|matrix|neighbour|vertex\(|\bself\b/i.test(a.result.msg));
    }
  }
});
