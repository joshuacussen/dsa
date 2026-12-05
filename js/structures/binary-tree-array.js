/* Binary search tree stored in an array. The root is index 0 and the node at index i has its
   children at 2i+1 and 2i+2, so there are no node objects and no pointers: an empty slot is None.

   Insert and search use a loop. The three traversals are written both ways: recursive (each call
   is a step-through frame whose argument is an index) and iterative (a stack of indices).
   The array starts with room for five levels (31 slots). When a value needs a slot past the end, insert
   calls grow(), which copies everything into an array twice the size plus one (another level), up to
   seven levels (127 slots); beyond that grow() raises an exception.
   State: { size, items: [value|null ...], output: [value...], visited: [index...] }. */

import { RAISE } from './stack-shared.js';
import { call, raise } from './call.js';
import { TreeView, drawArray } from '../tree-view.js';
import { less, same, traversalMeta, walkListings, traversals, outputMsg, makeOps, STACK_LINE, QUEUE_LINE, withStack, treeDescriptor } from './tree-shared.js';

const SIZE = 31;          // the starting size: five levels
const LIMIT = 127;        // the most it will grow to: seven levels

const OP_META = {
  insert:    { label: 'Insert', name: { py: 'insert', ocr: 'insert' }, kind: 'procedure', params: ['value'], locals: ['index'], assigns: [] },
  // called by insert when the array is too small (not a button)
  grow:      { label: 'Grow', name: { py: 'grow', ocr: 'grow' }, kind: 'procedure', params: [], locals: ['new_size', 'new_items', 'i'], assigns: ['items', 'max_size'] },
  search:    { label: 'Search', name: { py: 'search', ocr: 'search' }, kind: 'function', params: ['value'], locals: ['index'], assigns: [] },
  delete:    { label: 'Delete', name: { py: 'delete', ocr: 'delete' }, kind: 'function', params: ['value'], locals: ['index', 'replacement'], assigns: [] },
  ...traversalMeta('index', { pre: ['stack', 'index', 'child'], in: ['stack', 'index'], post: ['stack', 'index', 'last', 'top_index', 'right'], bfs: ['queue', 'index', 'child'] })
};

/* ---------- listings ---------- */
const lines = {
  grow: [
    { id: 'limit',  ind: 1, py: `if 2 * {max_size} + 1 > ${LIMIT}:`,      ocr: `if 2 * maxSize + 1 > ${LIMIT} then` },
    { id: 'raise',  ind: 2, ...RAISE('Tree too large') },
    { id: 'endlim', ind: 1, py: null,                                     ocr: 'endif' },
    { id: 'size',   ind: 1, py: 'new_size = 2 * {max_size} + 1',           ocr: 'newSize = 2 * maxSize + 1' },
    { id: 'new',    ind: 1, py: 'new_items = [None] * new_size',           ocr: 'array newItems[newSize]' },
    { id: 'for',    ind: 1, py: 'for i in range({max_size}):',             ocr: 'for i = 0 to maxSize - 1' },
    { id: 'copy',   ind: 2, py: 'new_items[i] = {items}[i]',               ocr: 'newItems[i] = items[i]' },
    { id: 'next',   ind: 1, py: null,                                      ocr: 'next i' },
    { id: 'setit',  ind: 1, py: '{items} = new_items',                     ocr: 'items = newItems' },
    { id: 'setsz',  ind: 1, py: '{max_size} = new_size',                   ocr: 'maxSize = newSize' }
  ],
  insert: [
    { id: 'idx',    ind: 1, py: 'index = 0',                                ocr: 'index = 0' },
    { id: 'while',  ind: 1, py: 'while {items}[index] is not None:',        ocr: 'while items[index] != null' },
    { id: 'lt',     ind: 2, py: 'if value < {items}[index]:',               ocr: 'if value < items[index] then' },
    { id: 'gol',    ind: 3, py: 'index = 2 * index + 1',                    ocr: 'index = 2 * index + 1' },
    { id: 'else',   ind: 2, py: 'else:',                                    ocr: 'else' },
    { id: 'gor',    ind: 3, py: 'index = 2 * index + 2',                    ocr: 'index = 2 * index + 2' },
    { id: 'endlt',  ind: 2, py: null,                                       ocr: 'endif' },
    { id: 'full',   ind: 2, py: 'if index >= {max_size}:',                  ocr: 'if index >= maxSize then' },
    { id: 'grow',   ind: 3, py: '{grow}()',                                 ocr: 'grow()' },
    { id: 'endfull', ind: 2, py: null,                                      ocr: 'endif' },
    { id: 'endw',   ind: 1, py: null,                                       ocr: 'endwhile' },
    { id: 'set',    ind: 1, py: '{items}[index] = value',                   ocr: 'items[index] = value' }
  ],
  search: [
    { id: 'idx',    ind: 1, py: 'index = 0',                                ocr: 'index = 0' },
    { id: 'while',  ind: 1, py: 'while index < {max_size} and {items}[index] is not None:', ocr: 'while index < maxSize and items[index] != null' },
    { id: 'eq',     ind: 2, py: 'if value == {items}[index]:',              ocr: 'if value == items[index] then' },
    { id: 'rett',   ind: 3, py: 'return True',                              ocr: 'return true' },
    { id: 'lt',     ind: 2, py: 'elif value < {items}[index]:',             ocr: 'elseif value < items[index] then' },
    { id: 'gol',    ind: 3, py: 'index = 2 * index + 1',                    ocr: 'index = 2 * index + 1' },
    { id: 'else',   ind: 2, py: 'else:',                                    ocr: 'else' },
    { id: 'gor',    ind: 3, py: 'index = 2 * index + 2',                    ocr: 'index = 2 * index + 2' },
    { id: 'endif',  ind: 2, py: null,                                       ocr: 'endif' },
    { id: 'endw',   ind: 1, py: null,                                       ocr: 'endwhile' },
    { id: 'retf',   ind: 1, py: 'return False',                             ocr: 'return false' }
  ]
};
// delete: find the value's index, then keep copying the next value up from below (the smallest on the right,
// or the largest on the left) until the slot at the bottom of the chain is a leaf, and empty that one
const KIDS = '2 * index + 1 < {max_size} and ({items}[2 * index + 1] is not None or {items}[2 * index + 2] is not None)';
const KIDS_OCR = '2 * index + 1 < maxSize and (items[2 * index + 1] != null or items[2 * index + 2] != null)';
lines.delete = [
  { id: 'idx',    ind: 1, py: 'index = 0',                                ocr: 'index = 0' },
  { id: 'find',   ind: 1, py: 'while index < {max_size} and {items}[index] is not None and {items}[index] != value:', ocr: 'while index < maxSize and items[index] != null and items[index] != value' },
  { id: 'lt',     ind: 2, py: 'if value < {items}[index]:',               ocr: 'if value < items[index] then' },
  { id: 'gol',    ind: 3, py: 'index = 2 * index + 1',                    ocr: 'index = 2 * index + 1' },
  { id: 'else',   ind: 2, py: 'else:',                                    ocr: 'else' },
  { id: 'gor',    ind: 3, py: 'index = 2 * index + 2',                    ocr: 'index = 2 * index + 2' },
  { id: 'endlt',  ind: 2, py: null,                                       ocr: 'endif' },
  { id: 'endfind', ind: 1, py: null,                                      ocr: 'endwhile' },
  { id: 'miss',   ind: 1, py: 'if index >= {max_size} or {items}[index] is None:', ocr: 'if index >= maxSize or items[index] == null then' },
  { id: 'retf',   ind: 2, py: 'return False',                             ocr: 'return false' },
  { id: 'endmiss', ind: 1, py: null,                                      ocr: 'endif' },
  { id: 'kids',   ind: 1, py: `while ${KIDS}:`,                           ocr: `while ${KIDS_OCR}` },
  { id: 'right',  ind: 2, py: 'if {items}[2 * index + 2] is not None:',   ocr: 'if items[2 * index + 2] != null then' },
  { id: 'rs',     ind: 3, py: 'replacement = 2 * index + 2',              ocr: 'replacement = 2 * index + 2' },
  { id: 'rwhile', ind: 3, py: 'while 2 * replacement + 1 < {max_size} and {items}[2 * replacement + 1] is not None:', ocr: 'while 2 * replacement + 1 < maxSize and items[2 * replacement + 1] != null' },
  { id: 'rgo',    ind: 4, py: 'replacement = 2 * replacement + 1',        ocr: 'replacement = 2 * replacement + 1' },
  { id: 'endrw',  ind: 3, py: null,                                       ocr: 'endwhile' },
  { id: 'elsek',  ind: 2, py: 'else:',                                    ocr: 'else' },
  { id: 'ls',     ind: 3, py: 'replacement = 2 * index + 1',              ocr: 'replacement = 2 * index + 1' },
  { id: 'lwhile', ind: 3, py: 'while 2 * replacement + 2 < {max_size} and {items}[2 * replacement + 2] is not None:', ocr: 'while 2 * replacement + 2 < maxSize and items[2 * replacement + 2] != null' },
  { id: 'lgo',    ind: 4, py: 'replacement = 2 * replacement + 2',        ocr: 'replacement = 2 * replacement + 2' },
  { id: 'endlw',  ind: 3, py: null,                                       ocr: 'endwhile' },
  { id: 'endk',   ind: 2, py: null,                                       ocr: 'endif' },
  { id: 'copy',   ind: 2, py: '{items}[index] = {items}[replacement]',    ocr: 'items[index] = items[replacement]' },
  { id: 'move',   ind: 2, py: 'index = replacement',                      ocr: 'index = replacement' },
  { id: 'endkids', ind: 1, py: null,                                      ocr: 'endwhile' },
  { id: 'clear',  ind: 1, py: '{items}[index] = None',                    ocr: 'items[index] = null' },
  { id: 'rett',   ind: 1, py: 'return True',                              ocr: 'return true' }
];

Object.assign(lines, walkListings({
  test:  { py: 'index < {max_size} and {items}[index] is not None', ocr: 'index < maxSize and items[index] != null' },
  print: { py: 'print({items}[index])', ocr: 'print(items[index])' },
  left:  { py: '2 * index + 1', ocr: '2 * index + 1' },
  right: { py: '2 * index + 2', ocr: '2 * index + 2' }
}));

const STACK = STACK_LINE;
const IN = 'index < {max_size} and {items}[index] is not None';
const IN_OCR = 'index < maxSize and items[index] != null';
// breadth-first: a Queue object holds the indices still to visit, so they come out level by level
lines.breadthFirst = [
  QUEUE_LINE,
  { id: 'if',     ind: 1, py: 'if {items}[0] is not None:',          ocr: 'if items[0] != null then' },
  { id: 'enq0',   ind: 2, py: 'queue.enqueue(0)',                    ocr: 'queue.enqueue(0)' },
  { id: 'endif0', ind: 1, py: null,                                  ocr: 'endif' },
  { id: 'while',  ind: 1, py: 'while not queue.is_empty():',         ocr: 'while queue.isEmpty() == false' },
  { id: 'deq',    ind: 2, py: 'index = queue.dequeue()',             ocr: 'index = queue.dequeue()' },
  { id: 'print',  ind: 2, py: 'print({items}[index])',               ocr: 'print(items[index])' },
  { id: 'cl',     ind: 2, py: 'child = 2 * index + 1',               ocr: 'child = 2 * index + 1' },
  { id: 'ifl',    ind: 2, py: 'if child < {max_size} and {items}[child] is not None:', ocr: 'if child < maxSize and items[child] != null then' },
  { id: 'enql',   ind: 3, py: 'queue.enqueue(child)',                ocr: 'queue.enqueue(child)' },
  { id: 'endifl', ind: 2, py: null,                                  ocr: 'endif' },
  { id: 'cr',     ind: 2, py: 'child = 2 * index + 2',               ocr: 'child = 2 * index + 2' },
  { id: 'ifr',    ind: 2, py: 'if child < {max_size} and {items}[child] is not None:', ocr: 'if child < maxSize and items[child] != null then' },
  { id: 'enqr',   ind: 3, py: 'queue.enqueue(child)',                ocr: 'queue.enqueue(child)' },
  { id: 'endifr', ind: 2, py: null,                                  ocr: 'endif' },
  { id: 'endw',   ind: 1, py: null,                                  ocr: 'endwhile' }
];
lines.preOrderIter = [
  STACK,
  { id: 'if',     ind: 1, py: 'if {items}[0] is not None:',          ocr: 'if items[0] != null then' },
  { id: 'push0',  ind: 2, py: 'stack.push(0)',                       ocr: 'stack.push(0)' },
  { id: 'endif0', ind: 1, py: null,                                  ocr: 'endif' },
  { id: 'while',  ind: 1, py: 'while not stack.is_empty():',         ocr: 'while stack.isEmpty() == false' },
  { id: 'pop',    ind: 2, py: 'index = stack.pop()',                 ocr: 'index = stack.pop()' },
  { id: 'print',  ind: 2, py: 'print({items}[index])',               ocr: 'print(items[index])' },
  { id: 'cr',     ind: 2, py: 'child = 2 * index + 2',               ocr: 'child = 2 * index + 2' },
  { id: 'ifr',    ind: 2, py: 'if child < {max_size} and {items}[child] is not None:', ocr: 'if child < maxSize and items[child] != null then' },
  { id: 'pushr',  ind: 3, py: 'stack.push(child)',                   ocr: 'stack.push(child)' },
  { id: 'endifr', ind: 2, py: null,                                  ocr: 'endif' },
  { id: 'cl',     ind: 2, py: 'child = 2 * index + 1',               ocr: 'child = 2 * index + 1' },
  { id: 'ifl',    ind: 2, py: 'if child < {max_size} and {items}[child] is not None:', ocr: 'if child < maxSize and items[child] != null then' },
  { id: 'pushl',  ind: 3, py: 'stack.push(child)',                   ocr: 'stack.push(child)' },
  { id: 'endifl', ind: 2, py: null,                                  ocr: 'endif' },
  { id: 'endw',   ind: 1, py: null,                                  ocr: 'endwhile' }
];
lines.inOrderIter = [
  STACK,
  { id: 'cur',    ind: 1, py: 'index = 0',                           ocr: 'index = 0' },
  { id: 'while',  ind: 1, py: `while (${IN}) or not stack.is_empty():`, ocr: `while (${IN_OCR}) or stack.isEmpty() == false` },
  { id: 'inner',  ind: 2, py: `while ${IN}:`,                        ocr: `while ${IN_OCR}` },
  { id: 'push',   ind: 3, py: 'stack.push(index)',                   ocr: 'stack.push(index)' },
  { id: 'gol',    ind: 3, py: 'index = 2 * index + 1',               ocr: 'index = 2 * index + 1' },
  { id: 'endin',  ind: 2, py: null,                                  ocr: 'endwhile' },
  { id: 'pop',    ind: 2, py: 'index = stack.pop()',                 ocr: 'index = stack.pop()' },
  { id: 'print',  ind: 2, py: 'print({items}[index])',               ocr: 'print(items[index])' },
  { id: 'gor',    ind: 2, py: 'index = 2 * index + 2',               ocr: 'index = 2 * index + 2' },
  { id: 'endw',   ind: 1, py: null,                                  ocr: 'endwhile' }
];
lines.postOrderIter = [
  STACK,
  { id: 'cur',    ind: 1, py: 'index = 0',                           ocr: 'index = 0' },
  { id: 'last',   ind: 1, py: 'last = None',                         ocr: 'last = null' },
  { id: 'while',  ind: 1, py: `while (${IN}) or not stack.is_empty():`, ocr: `while (${IN_OCR}) or stack.isEmpty() == false` },
  { id: 'ifc',    ind: 2, py: `if ${IN}:`,                           ocr: `if ${IN_OCR} then` },
  { id: 'push',   ind: 3, py: 'stack.push(index)',                   ocr: 'stack.push(index)' },
  { id: 'gol',    ind: 3, py: 'index = 2 * index + 1',               ocr: 'index = 2 * index + 1' },
  { id: 'else',   ind: 2, py: 'else:',                               ocr: 'else' },
  { id: 'peek',   ind: 3, py: 'top_index = stack.peek()',            ocr: 'topIndex = stack.peek()' },
  { id: 'cr',     ind: 3, py: 'right = 2 * top_index + 2',           ocr: 'right = 2 * topIndex + 2' },
  { id: 'ifr',    ind: 3, py: 'if right < {max_size} and {items}[right] is not None and right != last:', ocr: 'if right < maxSize and items[right] != null and right != last then' },
  { id: 'gor',    ind: 4, py: 'index = right',                       ocr: 'index = right' },
  { id: 'elser',  ind: 3, py: 'else:',                               ocr: 'else' },
  { id: 'print',  ind: 4, py: 'print({items}[top_index])',           ocr: 'print(items[topIndex])' },
  { id: 'pop',    ind: 4, py: 'last = stack.pop()',                  ocr: 'last = stack.pop()' },
  { id: 'endifr', ind: 3, py: null,                                  ocr: 'endif' },
  { id: 'endifc', ind: 2, py: null,                                  ocr: 'endif' },
  { id: 'endw',   ind: 1, py: null,                                  ocr: 'endwhile' }
];

/* ---------- generators ---------- */
const has = (S, i) => i < S.size && S.items[i] !== null;
const at = (S, i) => (i < S.size ? i : null);                  // a highlight only for a place that exists
const start = (S) => { S.visited = []; S.output = []; };
const showStack = (st) => `[${st.join(', ')}]`;
const side = (i, left) => 2 * i + (left ? 1 : 2);
const emit = (S, i) => { S.output.push(S.items[i]); S.visited.push(i); };

/** Make the array twice the size plus one (one more level) and copy everything across, or raise if that is too big. */
function* grow(S, L) {
  yield { line: 'def', msg: `Call grow(). The array has ${S.size} slots and the new value needs a slot past the end.` };
  yield { line: 'limit', msg: 2 * S.size + 1 > LIMIT ? `A bigger array would have ${2 * S.size + 1} slots, which is more than the ${LIMIT} allowed.` : `A bigger array would have ${2 * S.size + 1} slots, which is within the ${LIMIT} allowed.` };
  if (2 * S.size + 1 > LIMIT) {
    yield { line: 'raise', msg: 'The tree is too large, so raise an exception. It ends grow() and insert() too.', error: true };
    throw raise('Tree too large', 'Exception: Tree too large. The array cannot grow any more, so the value was not added.');
  }
  const size = 2 * S.size + 1;
  yield { line: 'size', msg: `new_size is twice the old size plus one: ${size}. That adds a whole new level.` };
  L.new_size = size;
  yield { line: 'new', msg: `Make a new array with ${size} empty slots.` };
  const items = Array(size).fill(null);
  L.new_items = `${size} slots`;
  for (let i = 0; i < S.size; i++) {
    yield { line: 'for', msg: `i is ${i}.` };
    L.i = i;
    yield { line: 'copy', msg: S.items[i] === null ? `Copy the empty slot ${i} across.` : `Copy ${S.items[i]} from index ${i} into the new array.` };
    items[i] = S.items[i];
  }
  yield { line: 'for', msg: `Every slot has been copied, so the loop ends.` };
  yield { line: 'setit', msg: 'items now refers to the new, bigger array.' };
  S.items = items;
  yield { line: 'setsz', msg: `max_size is now ${size}.` };
  S.size = size;
  return { msg: '' };
}

function* insert(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call insert(${v}). We want to add ${v} to the tree, in the right place.` };
  yield { line: 'idx', msg: 'Start at index 0, where the root is kept.', hl: 0 };
  let i = 0;
  L.index = i;
  for (;;) {
    yield { line: 'while', msg: S.items[i] !== null ? `Index ${i} holds ${S.items[i]}, so it is taken. Keep looking.` : `Index ${i} is empty, so this is where the value goes.`, hl: i };
    if (S.items[i] === null) break;
    const d = S.items[i];
    const left = less(v, d);
    yield { line: 'lt', msg: `Is ${v} less than ${d}? ${left ? 'Yes, so it belongs on the left.' : 'No, so it belongs on the right.'}`, hl: i };
    yield { line: left ? 'gol' : 'gor', msg: `The ${left ? 'left' : 'right'} child of index ${i} is at index ${side(i, left)}.`, hl: i };
    i = side(i, left);
    L.index = i;
    yield { line: 'full', msg: i >= S.size ? `Index ${i} is past the end of the array, which only has ${S.size} slots.` : `Index ${i} is inside the array.`, hl: at(S, i) };
    if (i >= S.size) {
      yield { line: 'grow', msg: 'The array is too small, so call grow() to make a bigger one.' };
      yield* call('grow', 'grow', (CL) => grow(S, CL), []);         // may raise, which ends insert too
      yield { line: 'grow', msg: `grow() has finished. The array now has ${S.size} slots.`, hl: at(S, i) };
    }
  }
  yield { line: 'set', msg: `Store ${v} at index ${i}.`, hl: i };
  S.items[i] = v;
  return { msg: `Inserted ${v}.` };
}

function* search(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call search(${v}). We want to know whether ${v} is in the tree.` };
  yield { line: 'idx', msg: 'Start at index 0, the root.', hl: 0 };
  let i = 0;
  L.index = i;
  for (;;) {
    yield { line: 'while', msg: i >= S.size ? `Index ${i} is past the end of the array, so there is nowhere left to look. Stop.` : S.items[i] === null ? `Index ${i} is empty, so there is nowhere left to look. Stop.` : `Index ${i} holds ${S.items[i]}, so keep looking.`, hl: at(S, i) };
    if (!has(S, i)) break;
    const d = S.items[i];
    yield { line: 'eq', msg: `Is ${v} equal to ${d}?`, hl: i };
    if (same(v, d)) {
      yield { line: 'rett', msg: `Yes, so ${v} is in the tree. Return true.`, hl: i };
      return { msg: `Found ${v}.`, ret: true };
    }
    const left = less(v, d);
    yield { line: 'lt', msg: `No. Is ${v} less than ${d}? ${left ? 'Yes, so look on the left.' : 'No, so look on the right.'}`, hl: i };
    yield { line: left ? 'gol' : 'gor', msg: `Move to index ${side(i, left)}.`, hl: i };
    i = side(i, left);
    L.index = i;
  }
  yield { line: 'retf', msg: `We ran off the bottom of the tree without finding ${v}. Return false.` };
  return { msg: `${v} is not in the tree.`, ret: false };
}

function* del(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call delete(${v}). We want to remove ${v} from the tree.` };
  yield { line: 'idx', msg: 'Start at index 0, the root.', hl: 0 };
  let i = 0;
  L.index = i;
  for (;;) {
    const found = has(S, i) && same(v, S.items[i]);
    yield { line: 'find', msg: i >= S.size ? `Index ${i} is past the end of the array. Stop looking.` : S.items[i] === null ? `Index ${i} is empty, so ${v} is not here. Stop looking.` : found ? `Index ${i} holds ${S.items[i]}, which is ${v}. Stop looking.` : `Index ${i} holds ${S.items[i]}, not ${v}. Keep looking.`, hl: at(S, i) };
    if (!has(S, i) || found) break;
    const left = less(v, S.items[i]);
    yield { line: 'lt', msg: `Is ${v} less than ${S.items[i]}? ${left ? 'Yes, so look on the left.' : 'No, so look on the right.'}`, hl: i };
    yield { line: left ? 'gol' : 'gor', msg: `Move to index ${side(i, left)}.`, hl: i };
    i = side(i, left); L.index = i;
  }
  yield { line: 'miss', msg: has(S, i) ? `${v} was found at index ${i}.` : `${v} was not found.`, hl: at(S, i) };
  if (!has(S, i)) {
    yield { line: 'retf', msg: `${v} is not in the tree, so there is nothing to delete. Return false.` };
    return { msg: `${v} is not in the tree, so nothing was deleted.`, ret: false };
  }
  const kids = (x) => 2 * x + 1 < S.size && (S.items[2 * x + 1] !== null || S.items[2 * x + 2] !== null);
  for (;;) {
    yield { line: 'kids', msg: kids(i) ? `Index ${i} has a child, so it cannot simply be emptied: a value from below has to move up into it.` : `Index ${i} has no children, so it can be emptied.`, hl: i };
    if (!kids(i)) break;
    const useRight = S.items[2 * i + 2] !== null;
    yield { line: 'right', msg: useRight ? `The right child, at index ${2 * i + 2}, is not empty, so use the smallest value in the right subtree.` : `The right child is empty, so use the largest value in the left subtree.`, hl: i };
    let r;
    if (useRight) {
      r = 2 * i + 2;
      yield { line: 'rs', msg: `Start the replacement at the right child, index ${r}.`, hl: r };
      L.replacement = r;
      for (;;) {
        const more = 2 * r + 1 < S.size && S.items[2 * r + 1] !== null;
        yield { line: 'rwhile', msg: more ? `Index ${r} has a left child, so there is a smaller value further down.` : `Index ${r} has no left child, so ${S.items[r]} is the smallest. Stop.`, hl: r };
        if (!more) break;
        yield { line: 'rgo', msg: `Move to the left child, index ${2 * r + 1}.`, hl: r };
        r = 2 * r + 1; L.replacement = r;
      }
    } else {
      r = 2 * i + 1;
      yield { line: 'ls', msg: `Start the replacement at the left child, index ${r}.`, hl: r };
      L.replacement = r;
      for (;;) {
        const more = 2 * r + 2 < S.size && S.items[2 * r + 2] !== null;
        yield { line: 'lwhile', msg: more ? `Index ${r} has a right child, so there is a larger value further down.` : `Index ${r} has no right child, so ${S.items[r]} is the largest. Stop.`, hl: r };
        if (!more) break;
        yield { line: 'lgo', msg: `Move to the right child, index ${2 * r + 2}.`, hl: r };
        r = 2 * r + 2; L.replacement = r;
      }
    }
    yield { line: 'copy', msg: `Copy ${S.items[r]} from index ${r} up into index ${i}.`, hl: i };
    S.items[i] = S.items[r];
    yield { line: 'move', msg: `Carry on from index ${r}: that copy is the one that now has to be removed.`, hl: r };
    i = r; L.index = i;
  }
  yield { line: 'clear', msg: `Empty index ${i}.`, hl: i };
  S.items[i] = null;
  yield { line: 'rett', msg: 'Return true.' };
  return { msg: `Deleted ${v}.`, ret: true };
}

/** How the recursive traversals read the array (see walk in tree-shared.js). A place is an index. */
const A = {
  param: 'index',
  start,
  root: () => 0,
  arg: (S, i) => i,
  hl: (S, i) => at(S, i),
  empty: (S, i) => !has(S, i),
  ifMsg: (S, i) => (i >= S.size ? `Index ${i} is past the end of the array, so there is nothing here. Return to the caller.` : S.items[i] === null ? `Index ${i} is empty, so there is nothing to do. Return to the caller.` : `Index ${i} holds ${S.items[i]}.`),
  value: (S, i) => S.items[i],
  visit: emit,
  *child(S, i, part) { return side(i, part === 'left'); },
  callMsg: (S, c, part, name) => `Call ${name} on the ${part} child, at index ${c}.`
};

function* preOrderIter(S, L) {
  start(S);
  const st = [];
  yield { line: 'def', msg: 'Call pre_order_iterative(). There is no recursion: a stack of indices still to visit does that job.' };
  yield { line: 'stack', msg: 'Make an empty stack to hold the indices still to visit.' };
  L.stack = showStack(st);
  const some = has(S, 0);
  yield { line: 'if', msg: some ? 'Index 0 holds the root, so the tree is not empty.' : 'Index 0 is empty, so the tree is empty.', hl: 0 };
  if (some) {
    yield { line: 'push0', msg: 'Push index 0, the root, onto the stack.', hl: 0 };
    st.push(0); L.stack = showStack(st);
  }
  for (;;) {
    yield { line: 'while', msg: st.length ? 'The stack is not empty, so there is still a node to visit.' : 'The stack is empty, so every node has been visited. The loop ends.' };
    if (!st.length) break;
    yield { line: 'pop', msg: `Pop the top of the stack: index ${st[st.length - 1]}.`, hl: st[st.length - 1] };
    const i = st.pop(); L.index = i; L.stack = showStack(st);
    yield { line: 'print', msg: `Output ${S.items[i]}.`, hl: i };
    emit(S, i);
    for (const left of [false, true]) {
      const c = side(i, left);
      yield { line: left ? 'cl' : 'cr', msg: `The ${left ? 'left' : 'right'} child is at index ${c}.`, hl: i };
      L.child = c;
      yield { line: left ? 'ifl' : 'ifr', msg: has(S, c) ? `Index ${c} holds ${S.items[c]}.` : c >= S.size ? `Index ${c} is past the end of the array.` : `Index ${c} is empty.`, hl: at(S, c) };
      if (has(S, c)) {
        yield { line: left ? 'pushl' : 'pushr', msg: left ? `Push index ${c}.` : `Push index ${c}. It goes in first so that the left child is on top and comes out first.`, hl: c };
        st.push(c); L.stack = showStack(st);
      }
    }
  }
  return { msg: outputMsg('preOrder', S) };
}

function* breadthFirst(S, L) {
  start(S);
  const q = [];
  yield { line: 'def', msg: 'Call breadth_first(). A queue holds the indices still to visit.' };
  yield { line: 'queue', msg: 'Make an empty queue.' };
  L.queue = showStack(q);
  const some = has(S, 0);
  yield { line: 'if', msg: some ? 'Index 0 holds the root, so the tree is not empty.' : 'Index 0 is empty, so the tree is empty.', hl: 0 };
  if (some) {
    yield { line: 'enq0', msg: 'Enqueue index 0, the root.', hl: 0 };
    q.push(0); L.queue = showStack(q);
  }
  for (;;) {
    yield { line: 'while', msg: q.length ? 'The queue is not empty, so there is still a node to visit.' : 'The queue is empty, so every node has been visited. The loop ends.' };
    if (!q.length) break;
    yield { line: 'deq', msg: `Dequeue the index at the front: ${q[0]}.`, hl: q[0] };
    const i = q.shift(); L.index = i; L.queue = showStack(q);
    yield { line: 'print', msg: `Output ${S.items[i]}.`, hl: i };
    emit(S, i);
    for (const left of [true, false]) {
      const c = side(i, left), k = left ? 'l' : 'r';
      yield { line: 'c' + k, msg: `The ${left ? 'left' : 'right'} child is at index ${c}.`, hl: i };
      L.child = c;
      yield { line: 'if' + k, msg: has(S, c) ? `Index ${c} holds ${S.items[c]}.` : c >= S.size ? `Index ${c} is past the end of the array.` : `Index ${c} is empty.`, hl: at(S, c) };
      if (has(S, c)) {
        yield { line: 'enq' + k, msg: `Enqueue index ${c} at the back of the queue.`, hl: c };
        q.push(c); L.queue = showStack(q);
      }
    }
  }
  return { msg: outputMsg('breadthFirst', S) };
}

function* inOrderIter(S, L) {
  start(S);
  const st = [];
  yield { line: 'def', msg: 'Call in_order_iterative(). A stack of indices we have passed on the way down replaces the recursion.' };
  yield { line: 'stack', msg: 'Make an empty stack.' };
  L.stack = showStack(st);
  let i = 0;
  yield { line: 'cur', msg: 'Start at index 0, the root.', hl: 0 };
  L.index = i;
  for (;;) {
    yield { line: 'while', msg: has(S, i) ? `Index ${i} holds a node, so there is somewhere to go down from.` : st.length ? `Index ${i} is empty but the stack is not, so there are nodes still waiting.` : `Index ${i} is empty and so is the stack, so every node has been visited. The loop ends.`, hl: at(S, i) };
    if (!has(S, i) && !st.length) break;
    for (;;) {
      yield { line: 'inner', msg: has(S, i) ? `Index ${i} holds a node, so go as far left as possible.` : `Index ${i} is empty: there is nothing further left.`, hl: at(S, i) };
      if (!has(S, i)) break;
      yield { line: 'push', msg: `Push index ${i}. We will come back to it once its left side is done.`, hl: i };
      st.push(i); L.stack = showStack(st);
      yield { line: 'gol', msg: `Move to the left child, at index ${side(i, true)}.`, hl: i };
      i = side(i, true); L.index = i;
    }
    yield { line: 'pop', msg: `Pop the top of the stack: index ${st[st.length - 1]}. Its left side is finished.`, hl: st[st.length - 1] };
    i = st.pop(); L.index = i; L.stack = showStack(st);
    yield { line: 'print', msg: `Output ${S.items[i]}.`, hl: i };
    emit(S, i);
    yield { line: 'gor', msg: `Move to the right child, at index ${side(i, false)}.`, hl: i };
    i = side(i, false); L.index = i;
  }
  return { msg: outputMsg('inOrder', S) };
}

function* postOrderIter(S, L) {
  start(S);
  const st = [];
  yield { line: 'def', msg: 'Call post_order_iterative(). A stack replaces the recursion, and last remembers the index we just finished.' };
  yield { line: 'stack', msg: 'Make an empty stack.' };
  L.stack = showStack(st);
  let i = 0;
  yield { line: 'cur', msg: 'Start at index 0, the root.', hl: 0 };
  L.index = i;
  let last = null;
  yield { line: 'last', msg: 'No node has been finished yet, so last is empty.' };
  L.last = last;
  for (;;) {
    yield { line: 'while', msg: has(S, i) ? `Index ${i} holds a node, so keep going.` : st.length ? `Index ${i} is empty but the stack is not, so there are nodes waiting.` : `Index ${i} is empty and so is the stack, so every node has been visited. The loop ends.`, hl: at(S, i) };
    if (!has(S, i) && !st.length) break;
    yield { line: 'ifc', msg: has(S, i) ? `Index ${i} holds a node, so go down the left side first.` : `Index ${i} is empty, so look at the index on top of the stack.`, hl: at(S, i) };
    if (has(S, i)) {
      yield { line: 'push', msg: `Push index ${i}.`, hl: i };
      st.push(i); L.stack = showStack(st);
      yield { line: 'gol', msg: `Move to the left child, at index ${side(i, true)}.`, hl: i };
      i = side(i, true); L.index = i;
    } else {
      yield { line: 'else', msg: 'Nothing further left.' };
      const top = st[st.length - 1];
      yield { line: 'peek', msg: `Look at the top of the stack without removing it: index ${top}.`, hl: top };
      L.top_index = top;
      const right = side(top, false);
      yield { line: 'cr', msg: `The right child of index ${top} is at index ${right}.`, hl: top };
      L.right = right;
      const go = has(S, right) && right !== last;
      yield { line: 'ifr', msg: !has(S, right) ? `Index ${right} is empty, so there is nothing to do on the right.` : right === last ? `Index ${right} is the node we just finished, so the right side is done.` : `Index ${right} holds ${S.items[right]}, which has not been visited yet.`, hl: top };
      if (go) {
        yield { line: 'gor', msg: `Move to index ${right}.`, hl: top };
        i = right; L.index = i;
      } else {
        yield { line: 'elser', msg: 'Both sides are finished, so this node can be output.', hl: top };
        yield { line: 'print', msg: `Output ${S.items[top]}.`, hl: top };
        emit(S, top);
        yield { line: 'pop', msg: `Pop index ${top} off the stack and remember it in last.`, hl: top };
        last = st.pop(); L.last = last; L.stack = showStack(st);
      }
    }
  }
  return { msg: outputMsg('postOrder', S) };
}

/* ---------- setup, view, descriptor ---------- */
function setup(lang, style) {
  if (lang === 'py') {
    return style === 'oop'
      ? [{ ind: 0, text: 'class BinaryTree:' },
        { ind: 1, text: 'def __init__(self, max_size):' },
        { ind: 2, text: 'self.max_size = max_size' },
        { ind: 2, text: 'self.items = [None] * max_size' },
        { ind: 0, text: `my_tree = BinaryTree(${SIZE})` }]
      : [{ ind: 0, text: `max_size = ${SIZE}` }, { ind: 0, text: 'items = [None] * max_size' }];
  }
  return style === 'oop'
    ? [{ ind: 0, text: 'class BinaryTree' },
      { ind: 1, text: `private array items[${SIZE}]` },
      { ind: 1, text: 'private maxSize' },
      { ind: 1, text: 'public procedure new()' },
      { ind: 2, text: `maxSize = ${SIZE}` },
      { ind: 1, text: 'endprocedure' },
      { ind: 0, text: 'endclass' },
      { ind: 0, text: 'myTree = new BinaryTree()' }]
    : [{ ind: 0, text: `global maxSize = ${SIZE}` }, { ind: 0, text: `global array items[${SIZE}]` }];
}

/** Draws the array as the same picture as the node-based tree, by describing it in that view's terms. */
class ArrayTreeView {
  constructor(stage) { this.view = new TreeView(stage, { data: drawArray }); }
  build(size) { this.view.build(size); }
  render(S, convention, hl, opts) {
    const nodes = {};
    S.items.forEach((data, i) => {
      if (has(S, i)) nodes[i + 1] = { id: i + 1, data, left: has(S, 2 * i + 1) ? 2 * i + 2 : null, right: has(S, 2 * i + 2) ? 2 * i + 3 : null };
    });
    const slot = typeof hl === 'number' && hl < S.size ? hl : null;
    const T = { size: S.size, root: has(S, 0) ? 1 : null, nodes, fresh: null, output: S.output, visited: S.visited.map((i) => i + 1), hlSlot: slot };
    this.view.render(T, convention, slot !== null && has(S, slot) ? slot + 1 : null, opts);
  }
}

const convention = {
  id: 'default',
  init() { return { size: SIZE, items: Array(SIZE).fill(null), output: [], visited: [] }; },
  setup: withStack(setup, LIMIT),
  ops: makeOps(OP_META, lines, { insert, grow, search, delete: del, ...traversals(A), preOrderIter, inOrderIter, postOrderIter, breadthFirst })
};

export const binaryTreeArray = {
  ...treeDescriptor(OP_META, A),
  id: 'bstarray',
  label: 'Array',
  title: 'Binary search tree (array)',
  /** The values in the tree (Search and Delete with an empty box pick one of these). */
  values: (S) => S.items.filter((v) => v !== null),
  conventions: { default: convention },
  convention: () => convention,
  createView: (stage) => new ArrayTreeView(stage),
  vars: (S) => [['max_size', S.size]]
};
