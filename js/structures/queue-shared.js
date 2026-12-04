/* Things every circular queue convention has in common: which operations exist, how they are
   named in each language, and the "setup" listing.

   The queue keeps three variables besides the array: front (index of the oldest item), rear
   (see the two conventions) and length (how many items it holds). Keeping length is what lets
   the queue tell "empty" from "full", because front and rear alone look the same in both. */

import { RAISE } from './stack-shared.js';
import { call } from './call.js';

export { RAISE };

export const OP_ORDER = ['enqueue', 'dequeue', 'peek', 'isEmpty', 'isFull'];

export const OP_META = {
  enqueue: { label: 'Enqueue',   name: { py: 'enqueue',  ocr: 'enqueue' },  kind: 'procedure', params: ['value'], assigns: ['rear', 'length'] },
  dequeue: { label: 'Dequeue',   name: { py: 'dequeue',  ocr: 'dequeue' },  kind: 'function',  params: [],        locals: ['value'], assigns: ['front', 'length'] },
  peek:    { label: 'Peek',      name: { py: 'peek',     ocr: 'peek' },     kind: 'function',  params: [],        assigns: [] },
  isEmpty: { label: 'Is empty?', name: { py: 'is_empty', ocr: 'isEmpty' },  kind: 'function',  params: [],        assigns: [] },
  isFull:  { label: 'Is full?',  name: { py: 'is_full',  ocr: 'isFull' },   kind: 'function',  params: [],        assigns: [] }
};

/** The next index after i, going back to 0 after the last slot. */
export const wrap = (i, size) => (i + 1) % size;

/** Builds the "setup" listing. `rearStart` is the starting value of rear. A circular queue also
 *  has a length attribute (how many items it holds); a linear queue does not. */
export function makeSetupFor({ rearStart, circular }) {
  const len = (text, ind) => (circular ? [{ ind, text }] : []);
  return function setup(lang, style, n) {
    if (lang === 'py' && style === 'oop') {
      return [
        { ind: 0, text: 'class Queue:' },
        { ind: 1, text: 'def __init__(self, max_size):' },
        { ind: 2, text: 'self.max_size = max_size' },
        { ind: 2, text: 'self.items = [None] * max_size' },
        { ind: 2, text: 'self.front = 0' },
        { ind: 2, text: `self.rear = ${rearStart}` },
        ...len('self.length = 0', 2),
        { ind: 0, text: `my_queue = Queue(${n})` }
      ];
    }
    if (lang === 'py') {
      return [
        { ind: 0, text: `max_size = ${n}` },
        { ind: 0, text: 'items = [None] * max_size' },
        { ind: 0, text: 'front = 0' },
        { ind: 0, text: `rear = ${rearStart}` },
        ...len('length = 0', 0)
      ];
    }
    if (style === 'oop') {
      return [
        { ind: 0, text: 'class Queue' },
        { ind: 1, text: `private array items[${n}]` },
        { ind: 1, text: 'private front' },
        { ind: 1, text: 'private rear' },
        ...len('private length', 1),
        { ind: 1, text: 'private maxSize' },
        { ind: 1, text: 'public procedure new()' },
        { ind: 2, text: `maxSize = ${n}` },
        { ind: 2, text: 'front = 0' },
        { ind: 2, text: `rear = ${rearStart}` },
        ...len('length = 0', 2),
        { ind: 1, text: 'endprocedure' },
        { ind: 0, text: 'endclass' },
        { ind: 0, text: 'myQueue = new Queue()' }
      ];
    }
    return [
      { ind: 0, text: `global maxSize = ${n}` },
      { ind: 0, text: `global array items[${n}]` },
      { ind: 0, text: 'global front = 0' },
      { ind: 0, text: `global rear = ${rearStart}` },
      ...len('global length = 0', 0)
    ];
  };
}

export const makeSetup = (rearStart) => makeSetupFor({ rearStart, circular: true });

/* Operations that do not depend on which way rear points. Each takes the state S. */
export const sharedLines = {
  dequeue: [
    { id: 'if',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
    { id: 'raise', ind: 2, ...RAISE('Queue underflow') },
    { id: 'endif', ind: 1, py: null,                                   ocr: 'endif' },
    { id: 'read',  ind: 1, py: 'value = {items}[{front}]',             ocr: 'value = {items}[{front}]' },
    { id: 'front', ind: 1, py: '{front} = ({front} + 1) % {max_size}',     ocr: '{front} = ({front} + 1) MOD maxSize' },
    { id: 'dec',   ind: 1, py: '{length} = {length} - 1',              ocr: '{length} = {length} - 1' },
    { id: 'ret',   ind: 1, py: 'return value',                         ocr: 'return value' }
  ],
  peek: [
    { id: 'if',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
    { id: 'raise', ind: 2, ...RAISE('Queue is empty') },
    { id: 'endif', ind: 1, py: null,                                   ocr: 'endif' },
    { id: 'ret',   ind: 1, py: 'return {items}[{front}]',              ocr: 'return {items}[{front}]' }
  ],
  isEmpty: [
    { id: 'ret',   ind: 1, py: 'return {length} == 0',                 ocr: 'return {length} == 0' }
  ],
  isFull: [
    { id: 'ret',   ind: 1, py: 'return {length} == {max_size}',            ocr: 'return {length} == maxSize' }
  ]
};

export function* dequeue(S, L) {
  yield { line: 'def', msg: 'Call dequeue(). We want to remove the item at the front and give it back.' };
  yield { line: 'if', msg: 'First ask whether the queue is empty, by calling isEmpty().' };
  const empty = yield* call('if', 'isEmpty', isEmpty(S));
  yield { line: 'if', msg: `isEmpty() gave back ${empty ? 'true' : 'false'}, so the queue is ${empty ? 'empty' : 'not empty'}.` };
  if (empty) {
    yield { line: 'raise', msg: 'There is nothing to remove. An exception is raised and dequeue stops here, so nothing is returned.', error: true };
    return { msg: 'Exception: Queue underflow', error: true };
  }
  const v = S.items[S.front];
  yield { line: 'read', msg: `Copy the front item, items[${S.front}] which is ${v}, into value.`, hl: S.front };
  L.value = v;
  const next = wrap(S.front, S.size);
  yield {
    line: 'front',
    msg: next === 0 && S.front !== 0
      ? `Move front on one place. It was at the last slot, ${S.front}, so (${S.front} + 1) % ${S.size} takes it back round to 0.`
      : `Move front on one place, from ${S.front} to ${next}. ${v} is still in the array, but it is behind front so it no longer counts as part of the queue.`,
    hl: S.front
  };
  S.live[S.front] = false;
  S.front = next;
  yield { line: 'dec', msg: `One fewer item is waiting, so length goes down from ${S.length} to ${S.length - 1}.` };
  S.length--;
  yield { line: 'ret', msg: `Return ${v}.` };
  return { msg: `Dequeued ${v}.`, ret: v };
}

export function* peek(S) {
  yield { line: 'def', msg: 'Call peek(). We want to look at the front item without removing it.' };
  yield { line: 'if', msg: 'First ask whether the queue is empty, by calling isEmpty().' };
  const empty = yield* call('if', 'isEmpty', isEmpty(S));
  yield { line: 'if', msg: `isEmpty() gave back ${empty ? 'true' : 'false'}, so the queue is ${empty ? 'empty' : 'not empty'}.` };
  if (empty) {
    yield { line: 'raise', msg: 'There is nothing to look at. An exception is raised and peek stops here, so nothing is returned.', error: true };
    return { msg: 'Exception: Queue is empty', error: true };
  }
  const v = S.items[S.front];
  yield { line: 'ret', msg: `Return items[${S.front}], which is ${v}. front does not move, so the queue is unchanged.`, hl: S.front };
  return { msg: `The front item is ${v}. The queue is unchanged.`, ret: v };
}

export function* isEmpty(S) {
  yield { line: 'def', msg: 'Call isEmpty(). It reports whether there is anything in the queue.' };
  const r = S.length === 0;
  yield { line: 'ret', msg: `length is ${S.length}. Is it 0? ${r ? 'Yes' : 'No'}, so the answer is ${r ? 'true' : 'false'}.` };
  return { msg: r ? 'The queue is empty.' : 'The queue is not empty.', ret: r };
}

export function* isFull(S) {
  yield { line: 'def', msg: 'Call isFull(). It reports whether there is any room left.' };
  const r = S.length === S.size;
  yield { line: 'ret', msg: `length is ${S.length} and max_size is ${S.size}. Are they equal? ${r ? 'Yes' : 'No'}, so the answer is ${r ? 'true' : 'false'}.` };
  return { msg: r ? 'The queue is full.' : 'The queue has room.', ret: r };
}

/** Fields and slot drawing shared by both conventions. */
export function baseState(size, rear) {
  return { size, items: new Array(size).fill(null), front: 0, rear, length: 0, writing: false, live: new Array(size).fill(false) };
}

export function slot(S, i) {
  const v = S.items[i];
  if (S.writing && i === S.rear) return { kind: 'pending', text: v === null || !S.showPending ? '...' : String(v) };
  if (S.live[i]) return { kind: 'live', text: v === null ? '' : String(v) };
  if (v !== null) return { kind: 'ghost', text: String(v) };
  return { kind: 'empty', text: '' };
}
