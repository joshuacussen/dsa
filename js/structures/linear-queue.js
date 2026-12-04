/* Linear queue in an array, with moving pointers.

   front and rear only ever move up the array and never wrap round, so every slot behind
   front is wasted for good: the queue can report "full" while most of the array is empty.
   That is the problem the circular queue solves.

   Two choices change how it behaves, so there is one convention per combination:
     - what rear points to: `last-item` (-1 when empty) or `next-free` (0 when empty)
     - what happens when the queue empties: `keep` the pointers where they are, or `reset`
       them to the start so the whole array can be used again

   There is no length variable: the queue is empty when rear has fallen behind front. */

import { RAISE } from './stack-shared.js';
import { OP_META as BASE_META, OP_ORDER, makeSetupFor } from './queue-shared.js';
import { call } from './call.js';
import { QueueView } from '../queue-view.js';

/* ---------- what each pointer convention means ---------- */
const POINTERS = {
  'last-item': {
    start: -1,
    isEmpty: (S) => S.rear < S.front,
    isFull: (S) => S.rear === S.size - 1,
    emptyPy: '{rear} < {front}', fullPy: '{rear} == {max_size} - 1', fullOcr: '{rear} == maxSize - 1',
    emptyWhy: (S) => `rear is ${S.rear} and front is ${S.front}. Has rear fallen behind front? ${S.rear < S.front ? 'Yes' : 'No'}`,
    fullWhy: (S) => `rear is ${S.rear} and max_size - 1 is ${S.size - 1}. Are they equal? ${S.rear === S.size - 1 ? 'Yes' : 'No'}`,
    live: (S, i) => i >= S.front && i <= S.rear
  },
  'next-free': {
    start: 0,
    isEmpty: (S) => S.front === S.rear,
    isFull: (S) => S.rear === S.size,
    emptyPy: '{front} == {rear}', fullPy: '{rear} == {max_size}', fullOcr: '{rear} == maxSize',
    emptyWhy: (S) => `front is ${S.front} and rear is ${S.rear}. Are they equal? ${S.front === S.rear ? 'Yes' : 'No'}`,
    fullWhy: (S) => `rear is ${S.rear} and max_size is ${S.size}. Are they equal? ${S.rear === S.size ? 'Yes' : 'No'}`,
    live: (S, i) => i >= S.front && i < S.rear
  }
};

function build(pointer, empty) {
  const P = POINTERS[pointer];
  const reset = empty === 'reset';
  const yes = (b) => (b ? 'true' : 'false');

  /* ---------- listings ---------- */
  const enqueueLines = pointer === 'last-item'
    ? [
      { id: 'if',    ind: 1, py: 'if {is_full}():', ocr: 'if isFull() then' },
      { id: 'raise', ind: 2, ...RAISE('Queue overflow') },
      { id: 'endif', ind: 1, py: null, ocr: 'endif' },
      { id: 'rear',  ind: 1, py: '{rear} = {rear} + 1', ocr: '{rear} = {rear} + 1' },
      { id: 'set',   ind: 1, py: '{items}[{rear}] = value', ocr: '{items}[{rear}] = value' }
    ]
    : [
      { id: 'if',    ind: 1, py: 'if {is_full}():', ocr: 'if isFull() then' },
      { id: 'raise', ind: 2, ...RAISE('Queue overflow') },
      { id: 'endif', ind: 1, py: null, ocr: 'endif' },
      { id: 'set',   ind: 1, py: '{items}[{rear}] = value', ocr: '{items}[{rear}] = value' },
      { id: 'rear',  ind: 1, py: '{rear} = {rear} + 1', ocr: '{rear} = {rear} + 1' }
    ];

  const dequeueLines = [
    { id: 'if',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
    { id: 'raise', ind: 2, ...RAISE('Queue underflow') },
    { id: 'endif', ind: 1, py: null, ocr: 'endif' },
    { id: 'read',  ind: 1, py: 'value = {items}[{front}]', ocr: 'value = {items}[{front}]' },
    { id: 'front', ind: 1, py: '{front} = {front} + 1', ocr: '{front} = {front} + 1' },
    ...(reset ? [
      { id: 'if2',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
      { id: 'resetR', ind: 2, py: `{rear} = ${P.start}`, ocr: `{rear} = ${P.start}` },
      { id: 'resetF', ind: 2, py: '{front} = 0', ocr: '{front} = 0' },
      { id: 'endif2', ind: 1, py: null, ocr: 'endif' }
    ] : []),
    { id: 'ret',   ind: 1, py: 'return value', ocr: 'return value' }
  ];

  const lines = {
    enqueue: enqueueLines,
    dequeue: dequeueLines,
    peek: [
      { id: 'if',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
      { id: 'raise', ind: 2, ...RAISE('Queue is empty') },
      { id: 'endif', ind: 1, py: null, ocr: 'endif' },
      { id: 'ret',   ind: 1, py: 'return {items}[{front}]', ocr: 'return {items}[{front}]' }
    ],
    isEmpty: [{ id: 'ret', ind: 1, py: `return ${P.emptyPy}`, ocr: `return ${P.emptyPy}` }],
    isFull:  [{ id: 'ret', ind: 1, py: `return ${P.fullPy}`, ocr: `return ${P.fullOcr}` }]
  };

  /* ---------- generators ---------- */
  function* isEmpty(S) {
    yield { line: 'def', msg: 'Call isEmpty(). It reports whether there is anything in the queue.' };
    const r = P.isEmpty(S);
    yield { line: 'ret', msg: `${P.emptyWhy(S)}, so the answer is ${yes(r)}.` };
    return { msg: r ? 'The queue is empty.' : 'The queue is not empty.', ret: r };
  }

  function* isFull(S) {
    yield { line: 'def', msg: 'Call isFull(). It reports whether rear has reached the end of the array.' };
    const r = P.isFull(S);
    const wasted = r && S.front > 0 ? ` Slots 0 to ${S.front - 1} are free, but rear never wraps round, so they cannot be used.` : '';
    yield { line: 'ret', msg: `${P.fullWhy(S)}, so the answer is ${yes(r)}.${wasted}` };
    return { msg: r ? 'The queue is full.' : 'The queue has room.', ret: r };
  }

  function* enqueue(S, L, v) {
    L.value = v;
    yield { line: 'def', msg: `Call enqueue(${v}). We want to add ${v} at the back of the queue.` };
    yield { line: 'if', msg: 'First ask whether the queue is full, by calling isFull().' };
    const full = yield* call('if', 'isFull', isFull(S));
    yield { line: 'if', msg: `isFull() gave back ${yes(full)}, so the queue is ${full ? 'full' : 'not full'}.` };
    if (full) {
      yield { line: 'raise', msg: 'There is no room at the end of the array. An exception is raised and enqueue stops here. Nothing changes.', error: true };
      return { msg: 'Exception: Queue overflow', error: true };
    }
    if (pointer === 'last-item') {
      yield { line: 'rear', msg: `Move rear up one place, from ${S.rear} to ${S.rear + 1}.` };
      S.rear++; S.writing = true; S.showPending = false;
      yield { line: 'set', msg: `Store ${v} in items[${S.rear}], the slot rear now points to.` };
      S.items[S.rear] = v; S.writing = false;
    } else {
      yield { line: 'set', msg: `Store ${v} in items[${S.rear}], the next free slot.` };
      S.items[S.rear] = v; S.writing = true; S.showPending = true;
      yield { line: 'rear', msg: `Move rear up one place, from ${S.rear} to ${S.rear + 1}, so it points at the next free slot again.` };
      S.rear++; S.writing = false; S.showPending = false;
    }
    return { msg: `Enqueued ${v}.` };
  }

  function* dequeue(S, L) {
    yield { line: 'def', msg: 'Call dequeue(). We want to remove the item at the front and give it back.' };
    yield { line: 'if', msg: 'First ask whether the queue is empty, by calling isEmpty().' };
    const none = yield* call('if', 'isEmpty', isEmpty(S));
    yield { line: 'if', msg: `isEmpty() gave back ${yes(none)}, so the queue is ${none ? 'empty' : 'not empty'}.` };
    if (none) {
      yield { line: 'raise', msg: 'There is nothing to remove. An exception is raised and dequeue stops here, so nothing is returned.', error: true };
      return { msg: 'Exception: Queue underflow', error: true };
    }
    const v = S.items[S.front];
    yield { line: 'read', msg: `Copy the front item, items[${S.front}] which is ${v}, into value.`, hl: S.front };
    L.value = v;
    yield {
      line: 'front',
      msg: `Move front up one place, from ${S.front} to ${S.front + 1}. ${v} is still in the array, but it is behind front now, so it no longer counts as part of the queue.${reset ? '' : ' The slot cannot be used again.'}`,
      hl: S.front
    };
    S.front++;
    if (reset) {
      yield { line: 'if2', msg: 'Now ask whether that was the last item, by calling isEmpty() again.' };
      const now = yield* call('if2', 'isEmpty', isEmpty(S));
      yield {
        line: 'if2',
        msg: now
          ? 'isEmpty() gave back true, so nothing is waiting and both pointers can go back to the start.'
          : 'isEmpty() gave back false, so items are still waiting and the pointers stay where they are.'
      };
      if (now) {
        yield { line: 'resetR', msg: `Put rear back to ${P.start}, ready for the first item.` };
        S.rear = P.start;
        yield { line: 'resetF', msg: 'Put front back to 0. All of the array can be used again.' };
        S.front = 0;
      }
    }
    yield { line: 'ret', msg: `Return ${v}.` };
    return { msg: `Dequeued ${v}.`, ret: v };
  }

  function* peek(S) {
    yield { line: 'def', msg: 'Call peek(). We want to look at the front item without removing it.' };
    yield { line: 'if', msg: 'First ask whether the queue is empty, by calling isEmpty().' };
    const none = yield* call('if', 'isEmpty', isEmpty(S));
    yield { line: 'if', msg: `isEmpty() gave back ${yes(none)}, so the queue is ${none ? 'empty' : 'not empty'}.` };
    if (none) {
      yield { line: 'raise', msg: 'There is nothing to look at. An exception is raised and peek stops here, so nothing is returned.', error: true };
      return { msg: 'Exception: Queue is empty', error: true };
    }
    const v = S.items[S.front];
    yield { line: 'ret', msg: `Return items[${S.front}], which is ${v}. front does not move, so the queue is unchanged.`, hl: S.front };
    return { msg: `The front item is ${v}. The queue is unchanged.`, ret: v };
  }

  return {
    id: `${pointer}/${empty}`,
    init(size) {
      return { size, items: new Array(size).fill(null), front: 0, rear: P.start, writing: false, showPending: false };
    },
    slot(S, i) {
      const v = S.items[i];
      if (S.writing && i === S.rear) return { kind: 'pending', text: S.showPending ? String(v) : '...' };
      if (P.live(S, i)) return { kind: 'live', text: v === null ? '' : String(v) };
      if (i < S.front) return { kind: 'wasted', text: v === null ? '' : String(v) };
      if (v !== null) return { kind: 'ghost', text: String(v) };
      return { kind: 'empty', text: '' };
    },
    setup: makeSetupFor({ rearStart: P.start, circular: false }),
    ops: {
      enqueue: { ...OP_META.enqueue, lines: lines.enqueue, gen: enqueue },
      dequeue: { ...OP_META.dequeue, lines: lines.dequeue, gen: dequeue, assigns: reset ? ['front', 'rear'] : ['front'] },
      peek:    { ...OP_META.peek,    lines: lines.peek,    gen: peek },
      isEmpty: { ...OP_META.isEmpty, lines: lines.isEmpty, gen: isEmpty },
      isFull:  { ...OP_META.isFull,  lines: lines.isFull,  gen: isFull }
    }
  };
}

// The linear queue has no length variable, and enqueue only assigns rear.
const OP_META = {
  ...BASE_META,
  enqueue: { ...BASE_META.enqueue, assigns: ['rear'] }
};

const conventions = {};
for (const pointer of Object.keys(POINTERS)) {
  for (const empty of ['keep', 'reset']) conventions[`${pointer}/${empty}`] = build(pointer, empty);
}

export const linearQueue = {
  id: 'linear',
  label: 'Linear (array)',
  title: 'Linear queue',
  noun: 'queue',
  pointerKey: 'rear',
  pointerLabel: 'rear points to',
  clearLabel: 'Clear queue',
  valueOp: 'enqueue',
  opOrder: OP_ORDER,
  opMeta: OP_META,
  conventions,
  /** Several settings choose the convention: here the rear pointer and what happens when empty. */
  convention: (get) => conventions[`${get('rear')}/${get('empty')}`],
  options: [{
    key: 'empty',
    label: 'When it empties',
    choices: [['keep', 'carry on'], ['reset', 'reset the pointers']]
  }],
  createView: (stage) => new QueueView(stage, { circular: false }),
  vars: (S) => [['front', S.front], ['rear', S.rear], ['max_size', S.size]]
};
