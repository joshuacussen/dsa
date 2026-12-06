/* Linked list in an array, with a free list (A Level, as OCR sets it out): two parallel arrays, data and
   pointer, where pointer[i] is the index of the item after slot i (-1 for none). start is the index of the
   first item in the list, and free the index of the first empty slot; the empty slots are linked together
   through pointer in the same way (the free list).

   Insert takes the slot at the front of the free list, stores the value, then links it in, keeping the list
   in order. Delete unlinks the slot, then puts it back at the front of the free list. Nothing in the array
   ever moves; deleting leaves the old value in data (drawn faded) until the slot is used again.

   State: { size, data[], pointer[], start, free, output, place }. `place` is a drawing aid, as in
   linked-list.js: where a slot on neither list sits while it moves between them. */

import { RAISE } from './stack-shared.js';
import { raise } from './call.js';
import { less, same } from './tree-shared.js';
import { ArrayListView } from '../array-list-view.js';

const OP_ORDER = ['insert', 'delete', 'search', 'traverse'];
const OP_META = {
  insert:   { label: 'Insert',   name: { py: 'insert',   ocr: 'insert' },   kind: 'procedure', params: ['value'], locals: ['new_index', 'current'], assigns: ['start', 'free'] },
  delete:   { label: 'Delete',   name: { py: 'delete',   ocr: 'delete' },   kind: 'function',  params: ['value'], locals: ['current', 'removed'], assigns: ['start', 'free'] },
  search:   { label: 'Search',   name: { py: 'search',   ocr: 'search' },   kind: 'function',  params: ['value'], locals: ['current'], assigns: [] },
  traverse: { label: 'Traverse', name: { py: 'traverse', ocr: 'traverse' }, kind: 'procedure', params: [],        locals: ['current'], assigns: [] }
};

const lines = {
  insert: [
    { id: 'iffull',  ind: 1, py: 'if {free} == -1:',                               ocr: 'if free == -1 then' },
    { id: 'raise',   ind: 2, ...RAISE('List is full') },
    { id: 'endfull', ind: 1, py: null,                                             ocr: 'endif' },
    { id: 'take',    ind: 1, py: 'new_index = {free}',                             ocr: 'newIndex = free' },
    { id: 'free',    ind: 1, py: '{free} = {pointer}[new_index]',                  ocr: 'free = pointer[newIndex]' },
    { id: 'store',   ind: 1, py: '{data}[new_index] = value',                      ocr: 'data[newIndex] = value' },
    { id: 'if',      ind: 1, py: 'if {start} == -1 or value < {data}[{start}]:',   ocr: 'if start == -1 or value < data[start] then' },
    { id: 'linkh',   ind: 2, py: '{pointer}[new_index] = {start}',                 ocr: 'pointer[newIndex] = start' },
    { id: 'sethead', ind: 2, py: '{start} = new_index',                            ocr: 'start = newIndex' },
    { id: 'else',    ind: 1, py: 'else:',                                          ocr: 'else' },
    { id: 'cur',     ind: 2, py: 'current = {start}',                              ocr: 'current = start' },
    { id: 'while',   ind: 2, py: 'while {pointer}[current] != -1 and {data}[{pointer}[current]] < value:', ocr: 'while pointer[current] != -1 and data[pointer[current]] < value' },
    { id: 'move',    ind: 3, py: 'current = {pointer}[current]',                   ocr: 'current = pointer[current]' },
    { id: 'endw',    ind: 2, py: null,                                             ocr: 'endwhile' },
    { id: 'linkn',   ind: 2, py: '{pointer}[new_index] = {pointer}[current]',      ocr: 'pointer[newIndex] = pointer[current]' },
    { id: 'linkc',   ind: 2, py: '{pointer}[current] = new_index',                 ocr: 'pointer[current] = newIndex' },
    { id: 'endif',   ind: 1, py: null,                                             ocr: 'endif' }
  ],
  delete: [
    { id: 'if0',     ind: 1, py: 'if {start} == -1:',                              ocr: 'if start == -1 then' },
    { id: 'retf0',   ind: 2, py: 'return False',                                   ocr: 'return false' },
    { id: 'endif0',  ind: 1, py: null,                                             ocr: 'endif' },
    { id: 'ifh',     ind: 1, py: 'if {data}[{start}] == value:',                   ocr: 'if data[start] == value then' },
    { id: 'remh',    ind: 2, py: 'removed = {start}',                              ocr: 'removed = start' },
    { id: 'movh',    ind: 2, py: '{start} = {pointer}[removed]',                   ocr: 'start = pointer[removed]' },
    { id: 'else',    ind: 1, py: 'else:',                                          ocr: 'else' },
    { id: 'cur',     ind: 2, py: 'current = {start}',                              ocr: 'current = start' },
    { id: 'while',   ind: 2, py: 'while {pointer}[current] != -1 and {data}[{pointer}[current]] != value:', ocr: 'while pointer[current] != -1 and data[pointer[current]] != value' },
    { id: 'move',    ind: 3, py: 'current = {pointer}[current]',                   ocr: 'current = pointer[current]' },
    { id: 'endw',    ind: 2, py: null,                                             ocr: 'endwhile' },
    { id: 'ifnone',  ind: 2, py: 'if {pointer}[current] == -1:',                   ocr: 'if pointer[current] == -1 then' },
    { id: 'retf',    ind: 3, py: 'return False',                                   ocr: 'return false' },
    { id: 'endnone', ind: 2, py: null,                                             ocr: 'endif' },
    { id: 'rem',     ind: 2, py: 'removed = {pointer}[current]',                   ocr: 'removed = pointer[current]' },
    { id: 'skip',    ind: 2, py: '{pointer}[current] = {pointer}[removed]',        ocr: 'pointer[current] = pointer[removed]' },
    { id: 'endifh',  ind: 1, py: null,                                             ocr: 'endif' },
    { id: 'tofree',  ind: 1, py: '{pointer}[removed] = {free}',                    ocr: 'pointer[removed] = free' },
    { id: 'setfree', ind: 1, py: '{free} = removed',                               ocr: 'free = removed' },
    { id: 'rett',    ind: 1, py: 'return True',                                    ocr: 'return true' }
  ],
  search: [
    { id: 'cur',     ind: 1, py: 'current = {start}',                              ocr: 'current = start' },
    { id: 'while',   ind: 1, py: 'while current != -1:',                           ocr: 'while current != -1' },
    { id: 'if',      ind: 2, py: 'if {data}[current] == value:',                   ocr: 'if data[current] == value then' },
    { id: 'rett',    ind: 3, py: 'return True',                                    ocr: 'return true' },
    { id: 'endif',   ind: 2, py: null,                                             ocr: 'endif' },
    { id: 'move',    ind: 2, py: 'current = {pointer}[current]',                   ocr: 'current = pointer[current]' },
    { id: 'endw',    ind: 1, py: null,                                             ocr: 'endwhile' },
    { id: 'retf',    ind: 1, py: 'return False',                                   ocr: 'return false' }
  ],
  traverse: [
    { id: 'cur',     ind: 1, py: 'current = {start}',                              ocr: 'current = start' },
    { id: 'while',   ind: 1, py: 'while current != -1:',                           ocr: 'while current != -1' },
    { id: 'print',   ind: 2, py: 'print({data}[current])',                         ocr: 'print(data[current])' },
    { id: 'move',    ind: 2, py: 'current = {pointer}[current]',                   ocr: 'current = pointer[current]' },
    { id: 'endw',    ind: 1, py: null,                                             ocr: 'endwhile' }
  ]
};

/** The slots in a chain, following pointer from `from`. */
export const chainFrom = (S, from) => { const out = []; for (let i = from; i !== -1 && out.length <= S.size; i = S.pointer[i]) out.push(i); return out; };
const pos = (S, i) => chainFrom(S, S.start).indexOf(i);

function start(S) { S.place = {}; S.output = []; }

function* insert(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call insert(${v}). We want to add ${v} in its place, keeping the list in order.` };
  const full = S.free === -1;
  yield { line: 'iffull', msg: full ? 'free is -1, so there is no empty slot.' : `free is ${S.free}, so there is an empty slot.`, hl: full ? undefined : S.free };
  if (full) {
    yield { line: 'raise', msg: 'There is nowhere to put the new item. An exception is raised and insert stops here.', error: true };
    throw raise('List is full', `Exception: List is full, so ${v} was not inserted.`);
  }
  yield { line: 'take', msg: `Take the first empty slot, index ${S.free}.`, hl: S.free };
  const n = S.free;
  L.new_index = n;
  yield { line: 'free', msg: S.pointer[n] === -1 ? 'Move free on to the slot after it: pointer is -1, so that was the last empty slot.' : `Move free on to the next empty slot, index ${S.pointer[n]}. Slot ${n} is no longer on the free list.`, hl: n };
  S.place = { [n]: S.start === -1 ? 0 : -0.5 };
  S.free = S.pointer[n];
  yield { line: 'store', msg: `Store ${v} in data[${n}].`, hl: n };
  S.data[n] = v;
  const first = S.start === -1 || less(v, S.data[S.start]);
  yield {
    line: 'if', hl: S.start === -1 ? n : S.start,
    msg: S.start === -1 ? 'start is -1, so the list is empty and the new item goes first.'
      : first ? `${v} is less than ${S.data[S.start]}, the first item, so it goes in front of it.`
        : `The list is not empty and ${v} is not less than ${S.data[S.start]}, the first item, so it goes further along.`
  };
  if (first) {
    yield { line: 'linkh', msg: `Set pointer[${n}] to start, which is ${S.start}.`, hl: n };
    S.pointer[n] = S.start;
    yield { line: 'sethead', msg: `Set start to ${n}. The new item is now first in the list.`, hl: n };
    S.start = n;
  } else {
    yield { line: 'cur', msg: `Start current at the first item, index ${S.start}.`, hl: S.start };
    let cur = S.start;
    L.current = cur;
    S.place[n] = 0.5;
    for (;;) {
      const nx = S.pointer[cur];
      const go = nx !== -1 && less(S.data[nx], v);
      yield {
        line: 'while', hl: nx === -1 ? cur : nx,
        msg: nx === -1 ? `pointer[${cur}] is -1: ${S.data[cur]} is the last item, so the new item goes after it.`
          : go ? `The next item, at index ${nx}, is ${S.data[nx]}, which is less than ${v}, so keep going.`
            : `The next item, at index ${nx}, is ${S.data[nx]}, which is not less than ${v}, so the new item goes in front of it.`
      };
      if (!go) break;
      yield { line: 'move', msg: `Move current on to index ${nx}.`, hl: nx };
      cur = nx;
      L.current = cur;
      S.place[n] = pos(S, cur) + 0.5;
    }
    yield { line: 'linkn', msg: `Set pointer[${n}] to pointer[${cur}], which is ${S.pointer[cur]}.`, hl: n };
    S.pointer[n] = S.pointer[cur];
    yield { line: 'linkc', msg: `Set pointer[${cur}] to ${n}. The new item is now part of the list.`, hl: cur };
    S.pointer[cur] = n;
  }
  S.place = {};
  return { msg: `Inserted ${v}.` };
}

function* del(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call delete(${v}). We want to remove ${v} from the list.` };
  yield { line: 'if0', msg: S.start === -1 ? 'start is -1, so the list is empty.' : `start is ${S.start}, so the list is not empty.` };
  if (S.start === -1) {
    yield { line: 'retf0', msg: 'There is nothing to delete. Return False.' };
    return { msg: `${v} is not in the list, so nothing was deleted.`, ret: false };
  }
  let r;
  const atHead = same(S.data[S.start], v);
  yield { line: 'ifh', msg: atHead ? `The first item, at index ${S.start}, is ${v}.` : `The first item, at index ${S.start}, is ${S.data[S.start]}, not ${v}.`, hl: S.start };
  if (atHead) {
    yield { line: 'remh', msg: `Remember its index, ${S.start}, in removed.`, hl: S.start };
    r = S.start;
    L.removed = r;
    yield { line: 'movh', msg: `Set start to pointer[${r}], which is ${S.pointer[r]}. Index ${r} is no longer in the list.`, hl: r };
    S.place = { [r]: 0 };
    S.start = S.pointer[r];
  } else {
    yield { line: 'cur', msg: `Start current at the first item, index ${S.start}.`, hl: S.start };
    let cur = S.start;
    L.current = cur;
    for (;;) {
      const nx = S.pointer[cur];
      const go = nx !== -1 && !same(S.data[nx], v);
      yield {
        line: 'while', hl: nx === -1 ? cur : nx,
        msg: nx === -1 ? `pointer[${cur}] is -1, so there is nothing left to look at.`
          : go ? `The next item, at index ${nx}, is ${S.data[nx]}, not ${v}, so keep going.` : `The next item, at index ${nx}, is ${v}. Stop here.`
      };
      if (!go) break;
      yield { line: 'move', msg: `Move current on to index ${nx}.`, hl: nx };
      cur = nx;
      L.current = cur;
    }
    const none = S.pointer[cur] === -1;
    yield { line: 'ifnone', msg: none ? `pointer[${cur}] is -1, so ${v} was not found.` : `pointer[${cur}] is ${S.pointer[cur]}, which holds ${v}.`, hl: cur };
    if (none) {
      yield { line: 'retf', msg: 'Return False.' };
      return { msg: `${v} is not in the list, so nothing was deleted.`, ret: false };
    }
    r = S.pointer[cur];
    yield { line: 'rem', msg: `Remember its index, ${r}, in removed.`, hl: r };
    L.removed = r;
    yield { line: 'skip', msg: `Set pointer[${cur}] to pointer[${r}], which is ${S.pointer[r]}, so the list skips index ${r}.`, hl: cur };
    S.place = { [r]: pos(S, r) };
    S.pointer[cur] = S.pointer[r];
  }
  yield { line: 'tofree', msg: `Set pointer[${r}] to free, which is ${S.free}, so slot ${r} leads on to the other empty slots.`, hl: r };
  S.pointer[r] = S.free;
  yield { line: 'setfree', msg: `Set free to ${r}. Slot ${r} is now the first empty slot, ready to be used again.`, hl: r };
  S.free = r;
  S.place = {};
  yield { line: 'rett', msg: 'Return True.' };
  return { msg: `Deleted ${v}.`, ret: true };
}

function* search(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call search(${v}). We want to know whether ${v} is in the list.` };
  let cur = S.start;
  yield { line: 'cur', msg: cur === -1 ? 'Start current at start, which is -1.' : `Start current at the first item, index ${cur}.`, hl: cur === -1 ? undefined : cur };
  L.current = cur;
  for (;;) {
    yield { line: 'while', msg: cur === -1 ? 'current is -1, so we have gone past the end of the list.' : `current is ${cur}, so look at that slot.`, hl: cur === -1 ? undefined : cur };
    if (cur === -1) break;
    const hit = same(S.data[cur], v);
    yield { line: 'if', msg: hit ? `data[${cur}] is ${v}.` : `data[${cur}] is ${S.data[cur]}, not ${v}.`, hl: cur };
    if (hit) {
      yield { line: 'rett', msg: 'Found it. Return True.', hl: cur };
      return { msg: `${v} is in the list.`, ret: true };
    }
    yield { line: 'move', msg: `Move current on to pointer[${cur}], which is ${S.pointer[cur]}.`, hl: cur };
    cur = S.pointer[cur];
    L.current = cur;
  }
  yield { line: 'retf', msg: `${v} was not found. Return False.` };
  return { msg: `${v} is not in the list.`, ret: false };
}

function* traverse(S, L) {
  start(S);
  yield { line: 'def', msg: 'Call traverse(). We want to output every item, from the first to the last.' };
  let cur = S.start;
  yield { line: 'cur', msg: cur === -1 ? 'Start current at start, which is -1.' : `Start current at the first item, index ${cur}.`, hl: cur === -1 ? undefined : cur };
  L.current = cur;
  for (;;) {
    yield { line: 'while', msg: cur === -1 ? 'current is -1, so we have gone past the end of the list. The loop ends.' : `current is ${cur}.`, hl: cur === -1 ? undefined : cur };
    if (cur === -1) break;
    yield { line: 'print', msg: `Output data[${cur}], which is ${S.data[cur]}.`, hl: cur };
    S.output.push(S.data[cur]);
    yield { line: 'move', msg: `Move current on to pointer[${cur}], which is ${S.pointer[cur]}.`, hl: cur };
    cur = S.pointer[cur];
    L.current = cur;
  }
  return { msg: S.output.length ? `Output: ${S.output.join(', ')}` : 'The list is empty, so there is nothing to output.' };
}

/** The setup: both arrays, every slot on the free list in order (0 -> 1 -> ... -> -1), and an empty list. */
function setup(lang, style, n) {
  const ptrs = `[${[...Array(n).keys()].map((i) => (i === n - 1 ? -1 : i + 1)).join(', ')}]`;
  if (lang === 'py') {
    if (style === 'oop') {
      return [
        { ind: 0, text: 'class LinkedList:' },
        { ind: 1, text: 'def __init__(self, max_size):' },
        { ind: 2, text: 'self.data = [None] * max_size' },
        { ind: 2, text: 'self.pointer = [0] * max_size' },
        { ind: 2, text: 'for i in range(max_size - 1):' },
        { ind: 3, text: 'self.pointer[i] = i + 1' },
        { ind: 2, text: 'self.pointer[max_size - 1] = -1' },
        { ind: 2, text: 'self.start = -1' },
        { ind: 2, text: 'self.free = 0' },
        { ind: 0, text: `my_list = LinkedList(${n})` }
      ];
    }
    return [
      { ind: 0, text: `data = [None] * ${n}` },
      { ind: 0, text: `pointer = ${ptrs}` },
      { ind: 0, text: 'start = -1' },
      { ind: 0, text: 'free = 0' }
    ];
  }
  const init = [
    { text: `for i = 0 to ${n - 2}` },
    { text: 'pointer[i] = i + 1', more: 1 },
    { text: 'next i' },
    { text: `pointer[${n - 1}] = -1` },
    { text: 'start = -1' },
    { text: 'free = 0' }
  ];
  if (style === 'oop') {
    return [
      { ind: 0, text: 'class LinkedList' },
      { ind: 1, text: `private array data[${n}]` },
      { ind: 1, text: `private array pointer[${n}]` },
      { ind: 1, text: 'private start' },
      { ind: 1, text: 'private free' },
      { ind: 1, text: 'public procedure new()' },
      ...init.map((l) => ({ ind: 2 + (l.more || 0), text: l.text })),
      { ind: 1, text: 'endprocedure' },
      { ind: 0, text: 'endclass' },
      { ind: 0, text: 'myList = new LinkedList()' }
    ];
  }
  return [
    { ind: 0, text: `array data[${n}]` },
    { ind: 0, text: `array pointer[${n}]` },
    ...init.map((l) => ({ ind: l.more || 0, text: l.text }))
  ];
}

const op = (k, gen) => ({ ...OP_META[k], lines: lines[k], gen });
const convention = {
  id: 'default',
  init(size) {
    return {
      size,
      data: Array(size).fill(null),
      pointer: [...Array(size).keys()].map((i) => (i === size - 1 ? -1 : i + 1)),
      start: -1,
      free: 0,
      place: {},
      output: []
    };
  },
  setup,
  ops: { insert: op('insert', insert), delete: op('delete', del), search: op('search', search), traverse: op('traverse', traverse) }
};

export const linkedListArray = {
  id: 'array',
  label: 'Array (free list)',
  title: 'Linked list (array with a free list)',
  noun: 'list',
  pointerKey: null,
  animates: true,
  bounded: false,              // it has a size, but it is not a stack or queue (the generic stack and queue tests skip it)
  clearLabel: 'Clear list',
  valueOp: 'insert',
  opOrder: OP_ORDER,
  opMeta: OP_META,
  values: (S) => chainFrom(S, S.start).map((i) => S.data[i]),
  conventions: { default: convention },
  convention: () => convention,
  createView: (stage) => new ArrayListView(stage),
  vars: (S) => [['start', S.start], ['free', S.free]]
};
