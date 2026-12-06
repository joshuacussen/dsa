/* Hash table with chaining (H446): each slot holds a link to a linked list of nodes (data, next), the keys
   that hashed to that index. hash_key(key) is key MOD max_size, as for linear probing.

   Insert builds a node, then makes it the start of its slot's chain or links it after the last node. Search
   walks the chain. Delete unlinks the node: the slot moves on to the next node when it is the first one,
   otherwise the node before it is linked past it. A table with chaining never fills up.

   State: { size, table: [node id | null], nodes, nextId, fresh, place } (nodes as in linked-shared.js).
   `place` is a drawing aid: { id: { slot, at } } for a node off its chain (being added, or just deleted). */

import { call } from './call.js';
import { ref, nodeInit, NODE_INIT_OP, NODE_INIT_META, nodeClass } from './linked-shared.js';
import { same } from './tree-shared.js';
import { OP_ORDER, HASH_META, HASH_LINES, hashKey, hashed, badKey, refuse } from './hash-probing.js';
import { ChainView } from '../hash-view.js';

const OP_META = {
  insert:  { label: 'Insert', name: { py: 'insert', ocr: 'insert' }, kind: 'procedure', params: ['key'], locals: ['new_node', 'index', 'current'], assigns: [] },
  search:  { label: 'Search', name: { py: 'search', ocr: 'search' }, kind: 'function',  params: ['key'], locals: ['index', 'current'], assigns: [] },
  delete:  { label: 'Delete', name: { py: 'delete', ocr: 'delete' }, kind: 'function',  params: ['key'], locals: ['index', 'current'], assigns: [] },
  hashKey: HASH_META,
  nodeInit: NODE_INIT_META
};

const lines = {
  insert: [
    { id: 'new',     ind: 1, py: 'new_node = Node(key)',             ocr: 'newNode = new Node(key)' },
    { id: 'hash',    ind: 1, py: 'index = {hash_key}(key)',          ocr: 'index = hashKey(key)' },
    { id: 'if',      ind: 1, py: 'if {table}[index] is None:',       ocr: 'if table[index] == null then' },
    { id: 'setslot', ind: 2, py: '{table}[index] = new_node',        ocr: 'table[index] = newNode' },
    { id: 'else',    ind: 1, py: 'else:',                            ocr: 'else' },
    { id: 'cur',     ind: 2, py: 'current = {table}[index]',         ocr: 'current = table[index]' },
    { id: 'while',   ind: 2, py: 'while current.next is not None:',  ocr: 'while current.next != null' },
    { id: 'move',    ind: 3, py: 'current = current.next',           ocr: 'current = current.next' },
    { id: 'endw',    ind: 2, py: null,                               ocr: 'endwhile' },
    { id: 'link',    ind: 2, py: 'current.next = new_node',          ocr: 'current.next = newNode' },
    { id: 'endif',   ind: 1, py: null,                               ocr: 'endif' }
  ],
  search: [
    { id: 'hash',    ind: 1, py: 'index = {hash_key}(key)',          ocr: 'index = hashKey(key)' },
    { id: 'cur',     ind: 1, py: 'current = {table}[index]',         ocr: 'current = table[index]' },
    { id: 'while',   ind: 1, py: 'while current is not None:',       ocr: 'while current != null' },
    { id: 'if',      ind: 2, py: 'if current.data == key:',          ocr: 'if current.data == key then' },
    { id: 'rett',    ind: 3, py: 'return True',                      ocr: 'return true' },
    { id: 'endif',   ind: 2, py: null,                               ocr: 'endif' },
    { id: 'move',    ind: 2, py: 'current = current.next',           ocr: 'current = current.next' },
    { id: 'endw',    ind: 1, py: null,                               ocr: 'endwhile' },
    { id: 'retf',    ind: 1, py: 'return False',                     ocr: 'return false' }
  ],
  delete: [
    { id: 'hash',    ind: 1, py: 'index = {hash_key}(key)',          ocr: 'index = hashKey(key)' },
    { id: 'if0',     ind: 1, py: 'if {table}[index] is None:',       ocr: 'if table[index] == null then' },
    { id: 'retf0',   ind: 2, py: 'return False',                     ocr: 'return false' },
    { id: 'endif0',  ind: 1, py: null,                               ocr: 'endif' },
    { id: 'ifh',     ind: 1, py: 'if {table}[index].data == key:',   ocr: 'if table[index].data == key then' },
    { id: 'movh',    ind: 2, py: '{table}[index] = {table}[index].next', ocr: 'table[index] = table[index].next' },
    { id: 'reth',    ind: 2, py: 'return True',                      ocr: 'return true' },
    { id: 'endifh',  ind: 1, py: null,                               ocr: 'endif' },
    { id: 'cur',     ind: 1, py: 'current = {table}[index]',         ocr: 'current = table[index]' },
    { id: 'while',   ind: 1, py: 'while current.next is not None:',  ocr: 'while current.next != null' },
    { id: 'ifn',     ind: 2, py: 'if current.next.data == key:',     ocr: 'if current.next.data == key then' },
    { id: 'skip',    ind: 3, py: 'current.next = current.next.next', ocr: 'current.next = current.next.next' },
    { id: 'rett',    ind: 3, py: 'return True',                      ocr: 'return true' },
    { id: 'endifn',  ind: 2, py: null,                               ocr: 'endif' },
    { id: 'move',    ind: 2, py: 'current = current.next',           ocr: 'current = current.next' },
    { id: 'endw',    ind: 1, py: null,                               ocr: 'endwhile' },
    { id: 'retf',    ind: 1, py: 'return False',                     ocr: 'return false' }
  ],
  hashKey: HASH_LINES
};

const chain = (S, i) => { const out = []; for (let id = S.table[i]; id !== null; id = S.nodes[id].next) out.push(id); return out; };

/** At the start of each operation, tidy away a node deleted last time. */
function start(S) {
  const live = new Set();
  for (let i = 0; i < S.size; i++) chain(S, i).forEach((id) => live.add(id));
  for (const id of Object.keys(S.nodes)) if (!live.has(Number(id))) delete S.nodes[id];
  S.fresh = null;
  S.place = {};
}

const slot = (i) => ({ slot: i });
const at = (id) => ({ node: id });

function* insert(S, L, key) {
  if (badKey(key)) return refuse(key);
  start(S);
  yield { line: 'def', msg: `Call insert(${key}).` };
  yield { line: 'new', msg: `Create a new node holding ${key}, by calling the Node constructor.` };
  S.place = { [S.nextId]: { slot: null } };                 // not in a row yet: to the right of the chains, at the top
  const id = yield* call('new', 'nodeInit', (CL) => nodeInit(S, CL, key), [key]);
  L.new_node = ref(S, id);
  const i = yield* hashed(S, L, key, slot);
  S.place = { [id]: { slot: i, at: chain(S, i).length } };   // it waits at the end of its chain
  const empty = S.table[i] === null;
  yield { line: 'if', msg: empty ? `Slot ${i} is empty, so the new node starts its chain.` : `Slot ${i} already has a chain, so the new node goes on the end of it.`, hl: slot(i) };
  if (empty) {
    yield { line: 'setslot', msg: `Point slot ${i} at the new node.`, hl: slot(i) };
    S.table[i] = id;
  } else {
    let cur = S.table[i];
    yield { line: 'cur', msg: `Start current at the first node in the chain, holding ${S.nodes[cur].data}.`, hl: at(cur) };
    L.current = ref(S, cur);
    for (;;) {
      const nx = S.nodes[cur].next;
      yield { line: 'while', msg: nx === null ? `The node holding ${S.nodes[cur].data} is the last in the chain.` : 'current is not the last node, so keep going.', hl: at(cur) };
      if (nx === null) break;
      yield { line: 'move', msg: `Move current on to the node holding ${S.nodes[nx].data}.`, hl: at(nx) };
      cur = nx;
      L.current = ref(S, cur);
    }
    yield { line: 'link', msg: `Link the last node to the new node. ${key} is now at the end of the chain.`, hl: at(cur) };
    S.nodes[cur].next = id;
  }
  S.fresh = null;
  S.place = {};
  return { msg: `Inserted ${key}.` };
}

function* search(S, L, key) {
  if (badKey(key)) return refuse(key);
  start(S);
  yield { line: 'def', msg: `Call search(${key}).` };
  const i = yield* hashed(S, L, key, slot);
  let cur = S.table[i];
  yield { line: 'cur', msg: cur === null ? `Slot ${i} is empty, so current starts empty.` : `Start current at the first node in slot ${i}'s chain.`, hl: cur === null ? slot(i) : at(cur) };
  L.current = ref(S, cur);
  for (;;) {
    yield { line: 'while', msg: cur === null ? 'current is empty: the end of the chain.' : 'current points at a node, so look at it.', hl: cur === null ? slot(i) : at(cur) };
    if (cur === null) break;
    const hit = same(S.nodes[cur].data, key);
    yield { line: 'if', msg: hit ? `This node holds ${key}.` : `This node holds ${S.nodes[cur].data}, not ${key}.`, hl: at(cur) };
    if (hit) {
      yield { line: 'rett', msg: 'Found it. Return True.', hl: at(cur) };
      return { msg: `${key} is in the table.`, ret: true };
    }
    const nx = S.nodes[cur].next;
    yield { line: 'move', msg: nx === null ? 'Move current on. There is no next node, so current becomes empty.' : `Move current on to the node holding ${S.nodes[nx].data}.`, hl: nx === null ? at(cur) : at(nx) };
    cur = nx;
    L.current = ref(S, cur);
  }
  yield { line: 'retf', msg: `${key} was not found. Return False.` };
  return { msg: `${key} is not in the table.`, ret: false };
}

function* del(S, L, key) {
  if (badKey(key)) return refuse(key);
  start(S);
  yield { line: 'def', msg: `Call delete(${key}).` };
  const i = yield* hashed(S, L, key, slot);
  const none = { msg: `${key} is not in the table, so nothing was deleted.`, ret: false };
  yield { line: 'if0', msg: S.table[i] === null ? `Slot ${i} is empty.` : `Slot ${i} has a chain.`, hl: slot(i) };
  if (S.table[i] === null) {
    yield { line: 'retf0', msg: 'There is nothing to delete. Return False.' };
    return none;
  }
  const h = S.table[i];
  const atHead = same(S.nodes[h].data, key);
  yield { line: 'ifh', msg: atHead ? `The first node in the chain holds ${key}.` : `The first node holds ${S.nodes[h].data}, not ${key}.`, hl: at(h) };
  if (atHead) {
    yield { line: 'movh', msg: `Point slot ${i} at the next node instead, skipping the one holding ${key}.`, hl: slot(i) };
    S.place = { [h]: { slot: i, at: 0 } };
    S.table[i] = S.nodes[h].next;
    yield { line: 'reth', msg: 'Return True.' };
    return { msg: `Deleted ${key}.`, ret: true };
  }
  let cur = h;
  yield { line: 'cur', msg: `Start current at the first node, holding ${S.nodes[h].data}.`, hl: at(h) };
  L.current = ref(S, cur);
  for (;;) {
    const nx = S.nodes[cur].next;
    yield { line: 'while', msg: nx === null ? 'current is the last node, so there is nothing left to look at.' : 'current has a next node, so look at it.', hl: at(nx ?? cur) };
    if (nx === null) break;
    const hit = same(S.nodes[nx].data, key);
    yield { line: 'ifn', msg: hit ? `The next node holds ${key}.` : `The next node holds ${S.nodes[nx].data}, not ${key}.`, hl: at(nx) };
    if (hit) {
      yield { line: 'skip', msg: `Link current past the node holding ${key}.`, hl: at(cur) };
      S.place = { [nx]: { slot: i, at: chain(S, i).indexOf(nx) } };
      S.nodes[cur].next = S.nodes[nx].next;
      yield { line: 'rett', msg: 'Return True.' };
      return { msg: `Deleted ${key}.`, ret: true };
    }
    yield { line: 'move', msg: `Move current on to the node holding ${S.nodes[nx].data}.`, hl: at(nx) };
    cur = nx;
    L.current = ref(S, cur);
  }
  yield { line: 'retf', msg: `${key} was not found. Return False.` };
  return none;
}

function setup(lang, style, n) {
  const node = nodeClass(lang);
  if (lang === 'py') {
    if (style === 'oop') {
      return [...node,
        { ind: 0, text: 'class HashTable:' },
        { ind: 1, text: 'def __init__(self, max_size):' },
        { ind: 2, text: 'self.max_size = max_size' },
        { ind: 2, text: 'self.table = [None] * max_size' },
        { ind: 0, text: `my_table = HashTable(${n})` }];
    }
    return [...node, { ind: 0, text: `max_size = ${n}` }, { ind: 0, text: 'table = [None] * max_size' }];
  }
  const fill = [{ text: `for i = 0 to ${n - 1}` }, { text: 'table[i] = null', more: 1 }, { text: 'next i' }];
  if (style === 'oop') {
    return [...node,
      { ind: 0, text: 'class HashTable' },
      { ind: 1, text: `private array table[${n}]` },
      { ind: 1, text: 'private maxSize' },
      { ind: 1, text: 'public procedure new()' },
      { ind: 2, text: `maxSize = ${n}` },
      ...fill.map((l) => ({ ind: 2 + (l.more || 0), text: l.text })),
      { ind: 1, text: 'endprocedure' },
      { ind: 0, text: 'endclass' },
      { ind: 0, text: 'myTable = new HashTable()' }];
  }
  return [...node, { ind: 0, text: `maxSize = ${n}` }, { ind: 0, text: `array table[${n}]` }, ...fill.map((l) => ({ ind: l.more || 0, text: l.text }))];
}

const op = (k, gen) => ({ ...OP_META[k], lines: lines[k], gen });
const convention = {
  id: 'default',
  init(size) { return { size, table: Array(size).fill(null), nodes: {}, nextId: 1, fresh: null, place: {} }; },
  setup,
  ops: { insert: op('insert', insert), search: op('search', search), delete: op('delete', del), hashKey: op('hashKey', hashKey), nodeInit: NODE_INIT_OP }
};

export const hashChaining = {
  id: 'chaining',
  label: 'Chaining',
  title: 'Hash table (chaining)',
  noun: 'hash table',
  pointerKey: null,
  animates: true,
  bounded: false,              // it has a size, but it is not a stack or queue (the generic stack and queue tests skip it)
  clearLabel: 'Clear table',
  valueOp: 'insert',
  opOrder: OP_ORDER,
  opMeta: OP_META,
  values: (S) => { const out = []; for (let i = 0; i < S.size; i++) chain(S, i).forEach((id) => out.push(S.nodes[id].data)); return out; },
  conventions: { default: convention },
  convention: () => convention,
  createView: (stage) => new ChainView(stage),
  vars: (S) => [['max_size', S.size]]
};
