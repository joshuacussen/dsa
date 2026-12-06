/* Hash table with open addressing and linear probing (H446). Keys are whole numbers; hash_key(key) is
   key MOD max_size, called as a step-through frame by every operation.

   Insert starts at the hashed index and moves along one slot at a time (wrapping round) until it finds an
   empty or deleted slot; after max_size moves every slot has been tried, so the table is full. Search and
   delete move along the same way until they find the key or an empty slot. Delete puts a DELETED marker in
   the slot rather than emptying it, so that a later search does not stop early at the gap.

   State: { size, table: [null | key | DELETED], output } */

import { RAISE } from './stack-shared.js';
import { call, raise } from './call.js';
import { same } from './tree-shared.js';
import { HashView } from '../hash-view.js';

export const DELETED = '#deleted';           // the marker (keys are whole numbers, so it can never be one)

export const OP_ORDER = ['insert', 'search', 'delete'];   // hashKey is only ever called by them
export const HASH_META = { label: 'Hash', name: { py: 'hash_key', ocr: 'hashKey' }, kind: 'function', params: ['key'], assigns: [] };
const OP_META = {
  insert:  { label: 'Insert', name: { py: 'insert', ocr: 'insert' }, kind: 'procedure', params: ['key'], locals: ['index', 'count'], assigns: [] },
  search:  { label: 'Search', name: { py: 'search', ocr: 'search' }, kind: 'function',  params: ['key'], locals: ['index', 'count'], assigns: [] },
  delete:  { label: 'Delete', name: { py: 'delete', ocr: 'delete' }, kind: 'function',  params: ['key'], locals: ['index', 'count'], assigns: [] },
  hashKey: HASH_META
};

export const HASH_LINES = [
  { id: 'ret', ind: 1, py: 'return key % {max_size}', ocr: 'return key MOD maxSize' }
];
const MOVE = [
  { id: 'move',  ind: 2, py: 'index = (index + 1) % {max_size}', ocr: 'index = (index + 1) MOD maxSize' },
  { id: 'count', ind: 2, py: 'count = count + 1',                ocr: 'count = count + 1' }
];
const lines = {
  insert: [
    { id: 'hash',   ind: 1, py: 'index = {hash_key}(key)',  ocr: 'index = hashKey(key)' },
    { id: 'zero',   ind: 1, py: 'count = 0',                ocr: 'count = 0' },
    { id: 'while',  ind: 1, py: 'while {table}[index] is not None and {table}[index] != DELETED:', ocr: 'while table[index] != null and table[index] != DELETED' },
    ...MOVE,
    { id: 'iffull', ind: 2, py: 'if count == {max_size}:',  ocr: 'if count == maxSize then' },
    { id: 'raise',  ind: 3, ...RAISE('Table is full') },
    { id: 'endif',  ind: 2, py: null,                       ocr: 'endif' },
    { id: 'endw',   ind: 1, py: null,                       ocr: 'endwhile' },
    { id: 'store',  ind: 1, py: '{table}[index] = key',     ocr: 'table[index] = key' }
  ],
  search: [
    { id: 'hash',   ind: 1, py: 'index = {hash_key}(key)',  ocr: 'index = hashKey(key)' },
    { id: 'zero',   ind: 1, py: 'count = 0',                ocr: 'count = 0' },
    { id: 'while',  ind: 1, py: 'while {table}[index] is not None and count < {max_size}:', ocr: 'while table[index] != null and count < maxSize' },
    { id: 'if',     ind: 2, py: 'if {table}[index] == key:', ocr: 'if table[index] == key then' },
    { id: 'rett',   ind: 3, py: 'return True',              ocr: 'return true' },
    { id: 'endif',  ind: 2, py: null,                       ocr: 'endif' },
    ...MOVE,
    { id: 'endw',   ind: 1, py: null,                       ocr: 'endwhile' },
    { id: 'retf',   ind: 1, py: 'return False',             ocr: 'return false' }
  ],
  delete: [
    { id: 'hash',   ind: 1, py: 'index = {hash_key}(key)',  ocr: 'index = hashKey(key)' },
    { id: 'zero',   ind: 1, py: 'count = 0',                ocr: 'count = 0' },
    { id: 'while',  ind: 1, py: 'while {table}[index] is not None and count < {max_size}:', ocr: 'while table[index] != null and count < maxSize' },
    { id: 'if',     ind: 2, py: 'if {table}[index] == key:', ocr: 'if table[index] == key then' },
    { id: 'mark',   ind: 3, py: '{table}[index] = DELETED', ocr: 'table[index] = DELETED' },
    { id: 'rett',   ind: 3, py: 'return True',              ocr: 'return true' },
    { id: 'endif',  ind: 2, py: null,                       ocr: 'endif' },
    ...MOVE,
    { id: 'endw',   ind: 1, py: null,                       ocr: 'endwhile' },
    { id: 'retf',   ind: 1, py: 'return False',             ocr: 'return false' }
  ],
  hashKey: HASH_LINES
};

/** Keys are whole numbers (0 or more). Anything else is turned away before the code runs. */
export const badKey = (v) => !/^\d+$/.test(String(v).trim());
export const refuse = (v) => ({ msg: `Keys in this hash table are whole numbers, so "${v}" was not used.` });

/** hash_key(key), as a call frame. */
export function* hashKey(S, key) {
  yield { line: 'def', msg: `Call hash_key(${key}).` };
  const h = Number(key) % S.size;
  yield { line: 'ret', msg: `${key} MOD ${S.size} is ${h}. Return ${h}.`, hl: undefined };
  return { msg: '', ret: h };
}
/** The calling line's two steps around hash_key: ask for it, then say what came back. */
export function* hashed(S, L, key, hlOf = (i) => i) {
  yield { line: 'hash', msg: `Work out the index for ${key} by calling hash_key(${key}).` };
  const i = yield* call('hash', 'hashKey', hashKey(S, key), [key]);
  L.index = i;
  yield { line: 'hash', msg: `hash_key gave back ${i}, so ${key} belongs at index ${i}.`, hl: hlOf(i) };
  return i;
}

const show = (v) => (v === DELETED ? 'DELETED' : v);
const cell = (S, i) => (S.table[i] === null ? `Slot ${i} is empty` : S.table[i] === DELETED ? `Slot ${i} is marked DELETED` : `Slot ${i} holds ${S.table[i]}`);

/** The two lines that move on to the next slot. */
function* move(S, L, i, c) {
  const n = (i + 1) % S.size;
  yield { line: 'move', msg: n === 0 ? `Move on to the next slot. Past the end, so wrap round to index 0.` : `Move on to the next slot, index ${n}.`, hl: n };
  L.index = n;
  yield { line: 'count', msg: `That is ${c + 1} ${c + 1 === 1 ? 'move' : 'moves'} along.`, hl: n };
  L.count = c + 1;
  return n;
}

function* insert(S, L, key) {
  if (badKey(key)) return refuse(key);
  yield { line: 'def', msg: `Call insert(${key}).` };
  let i = yield* hashed(S, L, key);
  yield { line: 'zero', msg: 'No moves yet, so count is 0.', hl: i };
  let c = 0;
  L.count = 0;
  for (;;) {
    const busy = S.table[i] !== null && S.table[i] !== DELETED;
    yield { line: 'while', msg: busy ? `${cell(S, i)}, so it is taken. Try the next one.` : `${cell(S, i)}, so ${key} can go here.`, hl: i };
    if (!busy) break;
    i = yield* move(S, L, i, c);
    c += 1;
    yield { line: 'iffull', msg: c === S.size ? `count is ${c}, the size of the table: every slot has been tried.` : `count is ${c}, less than ${S.size}, so there are still slots to try.`, hl: i };
    if (c === S.size) {
      yield { line: 'raise', msg: 'There is no free slot. An exception is raised and insert stops here.', error: true };
      throw raise('Table is full', `Exception: Table is full, so ${key} was not inserted.`);
    }
  }
  yield { line: 'store', msg: `Store ${key} in slot ${i}.`, hl: i };
  S.table[i] = key;
  return { msg: `Inserted ${key}.` };
}

/** Search and delete walk the same way; delete marks the slot when it finds the key. */
function* find(S, L, key, del) {
  if (badKey(key)) return refuse(key);
  yield { line: 'def', msg: `Call ${del ? 'delete' : 'search'}(${key}).` };
  let i = yield* hashed(S, L, key);
  yield { line: 'zero', msg: 'No moves yet, so count is 0.', hl: i };
  let c = 0;
  L.count = 0;
  for (;;) {
    const go = S.table[i] !== null && c < S.size;
    yield {
      line: 'while', hl: i,
      msg: S.table[i] === null ? `${cell(S, i)}. ${key} would have been put here, so it is not in the table.`
        : !go ? 'Every slot has been tried.' : `${cell(S, i)}, so keep looking.`
    };
    if (!go) break;
    const hit = S.table[i] !== DELETED && same(S.table[i], key);
    yield { line: 'if', msg: hit ? `Slot ${i} holds ${key}.` : `Slot ${i} holds ${show(S.table[i])}, not ${key}.`, hl: i };
    if (hit) {
      if (del) {
        yield { line: 'mark', msg: `Mark slot ${i} DELETED. It is not emptied, so that a search for a key further along does not stop here.`, hl: i };
        S.table[i] = DELETED;
      }
      yield { line: 'rett', msg: 'Return True.', hl: i };
      return { msg: del ? `Deleted ${key}.` : `${key} is in the table.`, ret: true };
    }
    i = yield* move(S, L, i, c);
    c += 1;
  }
  yield { line: 'retf', msg: `${key} was not found. Return False.` };
  return { msg: del ? `${key} is not in the table, so nothing was deleted.` : `${key} is not in the table.`, ret: false };
}

function setup(lang, style, n) {
  if (lang === 'py') {
    if (style === 'oop') {
      return [
        { ind: 0, text: 'DELETED = "deleted"' },
        { ind: 0, text: 'class HashTable:' },
        { ind: 1, text: 'def __init__(self, max_size):' },
        { ind: 2, text: 'self.max_size = max_size' },
        { ind: 2, text: 'self.table = [None] * max_size' },
        { ind: 0, text: `my_table = HashTable(${n})` }
      ];
    }
    return [
      { ind: 0, text: 'DELETED = "deleted"' },
      { ind: 0, text: `max_size = ${n}` },
      { ind: 0, text: 'table = [None] * max_size' }
    ];
  }
  const fill = [{ text: `for i = 0 to ${n - 1}` }, { text: 'table[i] = null', more: 1 }, { text: 'next i' }];
  if (style === 'oop') {
    return [
      { ind: 0, text: 'const DELETED = "deleted"' },
      { ind: 0, text: 'class HashTable' },
      { ind: 1, text: `private array table[${n}]` },
      { ind: 1, text: 'private maxSize' },
      { ind: 1, text: 'public procedure new()' },
      { ind: 2, text: `maxSize = ${n}` },
      ...fill.map((l) => ({ ind: 2 + (l.more || 0), text: l.text })),
      { ind: 1, text: 'endprocedure' },
      { ind: 0, text: 'endclass' },
      { ind: 0, text: 'myTable = new HashTable()' }
    ];
  }
  return [
    { ind: 0, text: 'const DELETED = "deleted"' },
    { ind: 0, text: `maxSize = ${n}` },
    { ind: 0, text: `array table[${n}]` },
    ...fill.map((l) => ({ ind: l.more || 0, text: l.text }))
  ];
}

const op = (k, gen) => ({ ...OP_META[k], lines: lines[k], gen });
const convention = {
  id: 'default',
  init(size) { return { size, table: Array(size).fill(null) }; },
  setup,
  ops: {
    insert: op('insert', insert),
    search: op('search', (S, L, k) => find(S, L, k, false)),
    delete: op('delete', (S, L, k) => find(S, L, k, true)),
    hashKey: op('hashKey', hashKey)
  }
};

export const hashProbing = {
  id: 'probing',
  label: 'Linear probing',
  title: 'Hash table (linear probing)',
  noun: 'hash table',
  pointerKey: null,
  bounded: false,              // it has a size, but it is not a stack or queue (the generic stack and queue tests skip it)
  clearLabel: 'Clear table',
  valueOp: 'insert',
  opOrder: OP_ORDER,
  opMeta: OP_META,
  values: (S) => S.table.filter((v) => v !== null && v !== DELETED),
  conventions: { default: convention },
  convention: () => convention,
  createView: (stage) => new HashView(stage),
  vars: (S) => [['max_size', S.size]]
};
