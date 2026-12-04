/* Circular queue where rear is the index of the next free slot (0 before anything is added).
   Enqueue: store, then move rear on (wrapping). Dequeue: read, move front on, shrink length.
   Errors are raised as exceptions, so the operation stops at that line. */

import {
  OP_META, makeSetup, sharedLines, RAISE, wrap, baseState, slot,
  dequeue, peek, isEmpty, isFull
} from './queue-shared.js';
import { call } from './call.js';

const lines = {
  enqueue: [
    { id: 'if',    ind: 1, py: 'if {is_full}():', ocr: 'if isFull() then' },
    { id: 'raise', ind: 2, ...RAISE('Queue overflow') },
    { id: 'endif', ind: 1, py: null,                                  ocr: 'endif' },
    { id: 'set',   ind: 1, py: '{items}[{rear}] = value',             ocr: '{items}[{rear}] = value' },
    { id: 'rear',  ind: 1, py: '{rear} = ({rear} + 1) % {max_size}',      ocr: '{rear} = ({rear} + 1) MOD maxSize' },
    { id: 'inc',   ind: 1, py: '{length} = {length} + 1',             ocr: '{length} = {length} + 1' }
  ],
  ...sharedLines
};

function* enqueue(S, L, v) {
  L.value = v;
  yield { line: 'def', msg: `Call enqueue(${v}). We want to add ${v} at the back of the queue.` };
  yield { line: 'if', msg: 'First ask whether the queue is full, by calling isFull().' };
  const full = yield* call('if', 'isFull', isFull(S));
  yield { line: 'if', msg: `isFull() gave back ${full ? 'true' : 'false'}, so the queue is ${full ? 'full' : 'not full'}.` };
  if (full) {
    yield { line: 'raise', msg: 'The queue is full, so there is no room. An exception is raised and enqueue stops here. Nothing changes.', error: true };
    return { msg: 'Exception: Queue overflow', error: true };
  }
  yield { line: 'set', msg: `Store ${v} in items[${S.rear}], the next free slot.` };
  S.items[S.rear] = v; S.writing = true; S.showPending = true;
  const next = wrap(S.rear, S.size);
  yield {
    line: 'rear',
    msg: S.rear === S.size - 1
      ? `Move rear on one place. It was at the last slot, ${S.rear}, so (${S.rear} + 1) % ${S.size} takes it back round to 0, the next free slot.`
      : `Move rear on one place, from ${S.rear} to ${next}, so it points at the next free slot again.`
  };
  S.live[S.rear] = true; S.writing = false; S.showPending = false;
  S.rear = next;
  yield { line: 'inc', msg: `One more item is waiting, so length goes up from ${S.length} to ${S.length + 1}.` };
  S.length++;
  return { msg: `Enqueued ${v}.` };
}

export const nextFree = {
  id: 'next-free',
  init(size) { return baseState(size, 0); },
  slot,
  setup: makeSetup(0),
  ops: {
    enqueue: { ...OP_META.enqueue, lines: lines.enqueue, gen: enqueue },
    dequeue: { ...OP_META.dequeue, lines: lines.dequeue, gen: dequeue },
    peek:    { ...OP_META.peek,    lines: lines.peek,    gen: peek },
    isEmpty: { ...OP_META.isEmpty, lines: lines.isEmpty, gen: isEmpty },
    isFull:  { ...OP_META.isFull,  lines: lines.isFull,  gen: isFull }
  }
};
