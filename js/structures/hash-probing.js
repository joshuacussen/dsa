/* Hash table with open addressing and linear probing (H446). hash_key(key) is called as a step-through frame
   by every operation; there are three to choose from (HASHES): key MOD max_size, folding (add the key's digits in
   pairs, then MOD max_size) and the ASCII sum (add each character's code, then MOD max_size), the last for word
   keys. Changing the hash function empties the table.

   Insert starts at the hashed index and moves along one slot at a time (wrapping round) until it finds an
   empty or deleted slot; after max_size moves every slot has been tried, so the table is full. Search and
   delete move along the same way until they find the key or an empty slot. Delete puts a DELETED marker in
   the slot rather than emptying it, so that a later search does not stop early at the gap.

   State: { size, hash, table: [null | key | DELETED] } */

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

/* ---------- the hash functions ---------- */
export const HASHES = {
  mod:   { label: 'Modulo', locals: [] },
  fold:  { label: 'Folding', locals: ['number', 'total'] },
  ascii: { label: 'ASCII sum', locals: ['total', 'i'] }
};
export const HASH_CHOICES = Object.entries(HASHES).map(([k, h]) => [k, h.label]);
export const hashMeta = (h) => ({ ...HASH_META, locals: HASHES[h].locals });
export const HASH_LINES = {
  mod: [
    { id: 'ret',   ind: 1, py: 'return key % {max_size}',            ocr: 'return key MOD maxSize' }
  ],
  fold: [
    { id: 'num',   ind: 1, py: 'number = key',                       ocr: 'number = key' },
    { id: 'zero',  ind: 1, py: 'total = 0',                          ocr: 'total = 0' },
    { id: 'while', ind: 1, py: 'while number > 0:',                  ocr: 'while number > 0' },
    { id: 'add',   ind: 2, py: 'total = total + number % 100',       ocr: 'total = total + number MOD 100' },
    { id: 'cut',   ind: 2, py: 'number = number // 100',             ocr: 'number = number DIV 100' },
    { id: 'endw',  ind: 1, py: null,                                 ocr: 'endwhile' },
    { id: 'ret',   ind: 1, py: 'return total % {max_size}',          ocr: 'return total MOD maxSize' }
  ],
  ascii: [
    { id: 'zero',  ind: 1, py: 'total = 0',                          ocr: 'total = 0' },
    { id: 'for',   ind: 1, py: 'for i in range(len(key)):',          ocr: 'for i = 0 to key.length - 1' },
    { id: 'add',   ind: 2, py: 'total = total + ord(key[i])',        ocr: 'total = total + ASC(key.substring(i, 1))' },
    { id: 'next',  ind: 1, py: null,                                 ocr: 'next i' },
    { id: 'ret',   ind: 1, py: 'return total % {max_size}',          ocr: 'return total MOD maxSize' }
  ]
};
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
  ]
};

/** Keys are whole numbers (up to nine digits), or words for the ASCII sum. Anything else is turned away before
    the code runs. */
const words = (S) => S.hash === 'ascii';
export const badKey = (S, v) => !(words(S) ? /^[\x21-\x7e]{1,12}$/ : /^\d{1,9}$/).test(String(v).trim());
export const refuse = (S, v) => ({
  msg: words(S) ? `Keys for the ASCII sum are single words of up to 12 characters, so "${v}" was not used.`
    : `Keys in this hash table are whole numbers (up to nine digits), so "${v}" was not used.`
});
/** Whether a slot's key is the one wanted (words exactly; numbers as numbers, so 07 is 7). */
export const sameKey = (S, a, b) => (words(S) ? String(a) === String(b) : same(a, b));
/** A key as the code writes it: a word in quotes. */
export const quote = (S, k) => (words(S) ? `"${k}"` : k);

const WORDS = ['cat', 'dog', 'owl', 'fish', 'frog', 'duck', 'lion', 'bear', 'wolf', 'mouse', 'horse', 'zebra', 'tiger', 'panda'];
/** A key for an empty box (picked before the operation starts, so stepping back replays it). */
export const randomKey = (S) => (words(S) ? WORDS[Math.floor(Math.random() * WORDS.length)]
  : S.hash === 'fold' ? String(Math.floor(Math.random() * 9900) + 100) : String(Math.floor(Math.random() * 99) + 1));

/** hash_key(key), as a call frame with its own locals (CL). */
export function* hashKey(S, key, CL = {}) {
  const n = S.size;
  yield { line: 'def', msg: `Call hash_key(${quote(S, key)}).` };
  if (S.hash === 'fold') {
    yield { line: 'num', msg: `Copy ${key} into number, so its digits can be taken off two at a time.` };
    CL.number = Number(key);
    yield { line: 'zero', msg: 'total starts at 0.' };
    CL.total = 0;
    for (;;) {
      const go = CL.number > 0;
      yield { line: 'while', msg: go ? `number is ${CL.number}, more than 0, so there are digits left to add.` : 'number is 0, so every pair of digits has been added.' };
      if (!go) break;
      const pair = CL.number % 100, next = Math.floor(CL.number / 100);
      yield { line: 'add', msg: `The last two digits of ${CL.number} are ${pair}. total is ${CL.total} + ${pair} = ${CL.total + pair}.` };
      CL.total += pair;
      yield { line: 'cut', msg: `Take those two digits off: ${CL.number} DIV 100 is ${next}.` };
      CL.number = next;
    }
    const h = CL.total % n;
    yield { line: 'ret', msg: `${CL.total} MOD ${n} is ${h}. Return ${h}.` };
    return { msg: '', ret: h };
  }
  if (S.hash === 'ascii') {
    const k = String(key);
    yield { line: 'zero', msg: 'total starts at 0.' };
    CL.total = 0;
    for (let i = 0; i < k.length; i++) {
      yield { line: 'for', msg: `i is ${i}: character ${i} of "${k}" is "${k[i]}".` };
      CL.i = i;
      const code = k.charCodeAt(i);
      yield { line: 'add', msg: `The ASCII code of "${k[i]}" is ${code}. total is ${CL.total} + ${code} = ${CL.total + code}.` };
      CL.total += code;
    }
    yield { line: 'for', msg: `Every character of "${k}" has been added.` };
    const h = CL.total % n;
    yield { line: 'ret', msg: `${CL.total} MOD ${n} is ${h}. Return ${h}.` };
    return { msg: '', ret: h };
  }
  const h = Number(key) % n;
  yield { line: 'ret', msg: `${key} MOD ${n} is ${h}. Return ${h}.` };
  return { msg: '', ret: h };
}
/** The calling line's two steps around hash_key: ask for it, then say what came back. */
export function* hashed(S, L, key, hlOf = (i) => i) {
  yield { line: 'hash', msg: `Work out the index for ${quote(S, key)} by calling hash_key(${quote(S, key)}).` };
  const i = yield* call('hash', 'hashKey', (CL) => hashKey(S, key, CL), [quote(S, key)]);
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
  if (badKey(S, key)) return refuse(S, key);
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
  if (badKey(S, key)) return refuse(S, key);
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
    const hit = S.table[i] !== DELETED && sameKey(S, S.table[i], key);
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
/** One convention per hash function: the same operations, a different hash_key. */
export const hashConventions = (make) => Object.fromEntries(Object.keys(HASHES).map((h) => [h, make(h, {
  ...hashMeta(h), lines: HASH_LINES[h], gen: (S, L, k) => hashKey(S, k, L)
})]));
const conventions = hashConventions((h, hashOp) => ({
  id: h,
  init(size) { return { size, hash: h, table: Array(size).fill(null) }; },
  setup,
  ops: {
    insert: op('insert', insert),
    search: op('search', (S, L, k) => find(S, L, k, false)),
    delete: op('delete', (S, L, k) => find(S, L, k, true)),
    hashKey: hashOp
  }
}));
/** What the two hash table descriptors share: the hash function choice and the box. */
export const hashDescriptor = (conventions) => ({
  conventions,
  convention: (get) => conventions[get('hash')],
  options: [{ key: 'hash', label: 'Hash function', choices: HASH_CHOICES }],
  randomArg: randomKey,
  maxLength: (S) => (words(S) ? 12 : S.hash === 'fold' ? 9 : 4),
  parseArg: (raw, S) => (words(S) ? String(raw).trim() : raw)
});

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
  ...hashDescriptor(conventions),
  createView: (stage) => new HashView(stage),
  vars: (S) => [['max_size', S.size]]
};
