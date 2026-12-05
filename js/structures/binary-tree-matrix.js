/* Binary search tree stored as an adjacency matrix. Each node has a number (its slot in `values`),
   and matrix[parent][child] is 1 when there is an edge from a parent down to a child, 0 otherwise.
   The matrix does not say left or right: child() works that out by comparing values (a child with a
   smaller value is the left one, otherwise it is the right one).

   The matrix is a fixed size (max_size nodes), like a graph with a fixed number of vertices, so a
   value that has nowhere to go raises an exception. The first free slot in `values` is used for a new node.
   Every operation is written both ways where the array tree has both (recursive and iterative traversals).
   State: { size, values: [value|null ...], matrix: [[0|1 ...] ...], root: node number|null,
            output: [value...], visited: [node number...] }.
   A step's `hl` is a node number, or { node, cell: [row, column] } to point at one cell of the matrix. */

import { RAISE } from './stack-shared.js';
import { call, raise } from './call.js';
import { TreeView } from '../tree-view.js';
import { less, same, traversalMeta, walkListings, traversals, outputMsg, makeOps, STACK_LINE, QUEUE_LINE, withStack, treeDescriptor } from './tree-shared.js';

const SIZE = 20;

const OP_META = {
  insert:    { label: 'Insert', name: { py: 'insert', ocr: 'insert' }, kind: 'procedure', params: ['value'], locals: ['node', 'current', 'placed', 'go_left', 'next_node'], assigns: ['root'] },
  search:    { label: 'Search', name: { py: 'search', ocr: 'search' }, kind: 'function', params: ['value'], locals: ['current'], assigns: [] },
  delete:    { label: 'Delete', name: { py: 'delete', ocr: 'delete' }, kind: 'function', params: ['value'], locals: ['parent', 'current', 'successor', 'kid'], assigns: ['root'] },
  ...traversalMeta('node', { pre: ['stack', 'node', 'kid'], in: ['stack', 'current'], post: ['stack', 'current', 'last', 'top_node', 'right'], bfs: ['queue', 'node', 'kid'] }),
  // called by the others to read the matrix (not a button): the node below `node` on one side, or None
  child:     { label: 'child', name: { py: 'child', ocr: 'child' }, kind: 'function', params: ['node', 'go_left'], ocrParams: ['node', 'goLeft'], locals: ['column'], assigns: [] }
};

/* ---------- listings ---------- */
const lines = {
  child: [
    { id: 'for',   ind: 1, py: 'for column in range({max_size}):',        ocr: 'for column = 0 to maxSize - 1' },
    { id: 'match', ind: 2, py: 'if {matrix}[node][column] == 1 and ({values}[column] < {values}[node]) == go_left:', ocr: 'if matrix[node, column] == 1 and (values[column] < values[node]) == goLeft then' },
    { id: 'ret',   ind: 3, py: 'return column',                          ocr: 'return column' },
    { id: 'endm',  ind: 2, py: null,                                     ocr: 'endif' },
    { id: 'next',  ind: 1, py: null,                                     ocr: 'next column' },
    { id: 'none',  ind: 1, py: 'return None',                            ocr: 'return null' }
  ],
  insert: [
    { id: 'node',    ind: 1, py: 'node = 0',                                       ocr: 'node = 0' },
    { id: 'find',    ind: 1, py: 'while node < {max_size} and {values}[node] is not None:', ocr: 'while node < maxSize and values[node] != null' },
    { id: 'inc',     ind: 2, py: 'node = node + 1',                                ocr: 'node = node + 1' },
    { id: 'endfind', ind: 1, py: null,                                             ocr: 'endwhile' },
    { id: 'full',    ind: 1, py: 'if node == {max_size}:',                         ocr: 'if node == maxSize then' },
    { id: 'raise',   ind: 2, ...RAISE('No space in the matrix') },
    { id: 'endfull', ind: 1, py: null,                                             ocr: 'endif' },
    { id: 'setv',    ind: 1, py: '{values}[node] = value',                         ocr: 'values[node] = value' },
    { id: 'isroot',  ind: 1, py: 'if {root} is None:',                             ocr: 'if root == null then' },
    { id: 'setroot', ind: 2, py: '{root} = node',                                  ocr: 'root = node' },
    { id: 'else',    ind: 1, py: 'else:',                                          ocr: 'else' },
    { id: 'cur',     ind: 2, py: 'current = {root}',                               ocr: 'current = root' },
    { id: 'placed',  ind: 2, py: 'placed = False',                                 ocr: 'placed = false' },
    { id: 'while',   ind: 2, py: 'while not placed:',                              ocr: 'while placed == false' },
    { id: 'dir',     ind: 3, py: 'go_left = value < {values}[current]',            ocr: 'goLeft = value < values[current]' },
    { id: 'next',    ind: 3, py: 'next_node = {child}(current, go_left)',          ocr: 'nextNode = child(current, goLeft)' },
    { id: 'isnone',  ind: 3, py: 'if next_node is None:',                          ocr: 'if nextNode == null then' },
    { id: 'link',    ind: 4, py: '{matrix}[current][node] = 1',                    ocr: 'matrix[current, node] = 1' },
    { id: 'done',    ind: 4, py: 'placed = True',                                  ocr: 'placed = true' },
    { id: 'elsen',   ind: 3, py: 'else:',                                          ocr: 'else' },
    { id: 'move',    ind: 4, py: 'current = next_node',                            ocr: 'current = nextNode' },
    { id: 'endn',    ind: 3, py: null,                                             ocr: 'endif' },
    { id: 'endw',    ind: 2, py: null,                                             ocr: 'endwhile' },
    { id: 'endroot', ind: 1, py: null,                                             ocr: 'endif' }
  ],
  search: [
    { id: 'cur',    ind: 1, py: 'current = {root}',                       ocr: 'current = root' },
    { id: 'while',  ind: 1, py: 'while current is not None:',             ocr: 'while current != null' },
    { id: 'eq',     ind: 2, py: 'if value == {values}[current]:',         ocr: 'if value == values[current] then' },
    { id: 'rett',   ind: 3, py: 'return True',                            ocr: 'return true' },
    { id: 'endeq',  ind: 2, py: null,                                     ocr: 'endif' },
    { id: 'step',   ind: 2, py: 'current = {child}(current, value < {values}[current])', ocr: 'current = child(current, value < values[current])' },
    { id: 'endw',   ind: 1, py: null,                                     ocr: 'endwhile' },
    { id: 'retf',   ind: 1, py: 'return False',                           ocr: 'return false' }
  ],
  delete: [
    { id: 'par',     ind: 1, py: 'parent = None',                         ocr: 'parent = null' },
    { id: 'cur',     ind: 1, py: 'current = {root}',                      ocr: 'current = root' },
    { id: 'find',    ind: 1, py: 'while current is not None and {values}[current] != value:', ocr: 'while current != null and values[current] != value' },
    { id: 'step',    ind: 2, py: 'parent = current',                      ocr: 'parent = current' },
    { id: 'go',      ind: 2, py: 'current = {child}(current, value < {values}[current])', ocr: 'current = child(current, value < values[current])' },
    { id: 'endfind', ind: 1, py: null,                                    ocr: 'endwhile' },
    { id: 'miss',    ind: 1, py: 'if current is None:',                   ocr: 'if current == null then' },
    { id: 'retf',    ind: 2, py: 'return False',                          ocr: 'return false' },
    { id: 'endmiss', ind: 1, py: null,                                    ocr: 'endif' },
    { id: 'two',     ind: 1, py: 'if {child}(current, True) is not None and {child}(current, False) is not None:', ocr: 'if child(current, true) != null and child(current, false) != null then' },
    { id: 'spar',    ind: 2, py: 'parent = current',                      ocr: 'parent = current' },
    { id: 'succ',    ind: 2, py: 'successor = {child}(current, False)',   ocr: 'successor = child(current, false)' },
    { id: 'swhile',  ind: 2, py: 'while {child}(successor, True) is not None:', ocr: 'while child(successor, true) != null' },
    { id: 'spar2',   ind: 3, py: 'parent = successor',                    ocr: 'parent = successor' },
    { id: 'sgo',     ind: 3, py: 'successor = {child}(successor, True)',  ocr: 'successor = child(successor, true)' },
    { id: 'endsw',   ind: 2, py: null,                                    ocr: 'endwhile' },
    { id: 'copy',    ind: 2, py: '{values}[current] = {values}[successor]', ocr: 'values[current] = values[successor]' },
    { id: 'cur2',    ind: 2, py: 'current = successor',                   ocr: 'current = successor' },
    { id: 'endtwo',  ind: 1, py: null,                                    ocr: 'endif' },
    { id: 'kl',      ind: 1, py: 'kid = {child}(current, True)',          ocr: 'kid = child(current, true)' },
    { id: 'kn',      ind: 1, py: 'if kid is None:',                       ocr: 'if kid == null then' },
    { id: 'kr',      ind: 2, py: 'kid = {child}(current, False)',         ocr: 'kid = child(current, false)' },
    { id: 'endkn',   ind: 1, py: null,                                    ocr: 'endif' },
    { id: 'isroot',  ind: 1, py: 'if parent is None:',                    ocr: 'if parent == null then' },
    { id: 'setroot', ind: 2, py: '{root} = kid',                          ocr: 'root = kid' },
    { id: 'else',    ind: 1, py: 'else:',                                 ocr: 'else' },
    { id: 'unl',     ind: 2, py: '{matrix}[parent][current] = 0',         ocr: 'matrix[parent, current] = 0' },
    { id: 'kq',      ind: 2, py: 'if kid is not None:',                   ocr: 'if kid != null then' },
    { id: 'lnk',     ind: 3, py: '{matrix}[parent][kid] = 1',             ocr: 'matrix[parent, kid] = 1' },
    { id: 'endkq',   ind: 2, py: null,                                    ocr: 'endif' },
    { id: 'endset',  ind: 1, py: null,                                    ocr: 'endif' },
    { id: 'ck',      ind: 1, py: 'if kid is not None:',                   ocr: 'if kid != null then' },
    { id: 'cc',      ind: 2, py: '{matrix}[current][kid] = 0',            ocr: 'matrix[current, kid] = 0' },
    { id: 'endck',   ind: 1, py: null,                                    ocr: 'endif' },
    { id: 'clr',     ind: 1, py: '{values}[current] = None',              ocr: 'values[current] = null' },
    { id: 'rett',    ind: 1, py: 'return True',                           ocr: 'return true' }
  ]
};
Object.assign(lines, walkListings({
  test:  { py: 'node is not None', ocr: 'node != null' },
  print: { py: 'print({values}[node])', ocr: 'print(values[node])' },
  left:  { py: '{child}(node, True)', ocr: 'child(node, true)' },
  right: { py: '{child}(node, False)', ocr: 'child(node, false)' }
}));

const STACK = STACK_LINE;
// breadth-first: a Queue object holds the node numbers still to visit, so they come out level by level
lines.breadthFirst = [
  QUEUE_LINE,
  { id: 'if',     ind: 1, py: 'if {root} is not None:',              ocr: 'if root != null then' },
  { id: 'enq0',   ind: 2, py: 'queue.enqueue({root})',               ocr: 'queue.enqueue(root)' },
  { id: 'endif0', ind: 1, py: null,                                  ocr: 'endif' },
  { id: 'while',  ind: 1, py: 'while not queue.is_empty():',         ocr: 'while queue.isEmpty() == false' },
  { id: 'deq',    ind: 2, py: 'node = queue.dequeue()',              ocr: 'node = queue.dequeue()' },
  { id: 'print',  ind: 2, py: 'print({values}[node])',               ocr: 'print(values[node])' },
  { id: 'kl',     ind: 2, py: 'kid = {child}(node, True)',           ocr: 'kid = child(node, true)' },
  { id: 'ifl',    ind: 2, py: 'if kid is not None:',                 ocr: 'if kid != null then' },
  { id: 'enql',   ind: 3, py: 'queue.enqueue(kid)',                  ocr: 'queue.enqueue(kid)' },
  { id: 'endifl', ind: 2, py: null,                                  ocr: 'endif' },
  { id: 'kr',     ind: 2, py: 'kid = {child}(node, False)',          ocr: 'kid = child(node, false)' },
  { id: 'ifr',    ind: 2, py: 'if kid is not None:',                 ocr: 'if kid != null then' },
  { id: 'enqr',   ind: 3, py: 'queue.enqueue(kid)',                  ocr: 'queue.enqueue(kid)' },
  { id: 'endifr', ind: 2, py: null,                                  ocr: 'endif' },
  { id: 'endw',   ind: 1, py: null,                                  ocr: 'endwhile' }
];
lines.preOrderIter = [
  STACK,
  { id: 'if',     ind: 1, py: 'if {root} is not None:',              ocr: 'if root != null then' },
  { id: 'push0',  ind: 2, py: 'stack.push({root})',                  ocr: 'stack.push(root)' },
  { id: 'endif0', ind: 1, py: null,                                  ocr: 'endif' },
  { id: 'while',  ind: 1, py: 'while not stack.is_empty():',         ocr: 'while stack.isEmpty() == false' },
  { id: 'pop',    ind: 2, py: 'node = stack.pop()',                  ocr: 'node = stack.pop()' },
  { id: 'print',  ind: 2, py: 'print({values}[node])',               ocr: 'print(values[node])' },
  { id: 'kr',     ind: 2, py: 'kid = {child}(node, False)',          ocr: 'kid = child(node, false)' },
  { id: 'ifr',    ind: 2, py: 'if kid is not None:',                 ocr: 'if kid != null then' },
  { id: 'pushr',  ind: 3, py: 'stack.push(kid)',                     ocr: 'stack.push(kid)' },
  { id: 'endifr', ind: 2, py: null,                                  ocr: 'endif' },
  { id: 'kl',     ind: 2, py: 'kid = {child}(node, True)',           ocr: 'kid = child(node, true)' },
  { id: 'ifl',    ind: 2, py: 'if kid is not None:',                 ocr: 'if kid != null then' },
  { id: 'pushl',  ind: 3, py: 'stack.push(kid)',                     ocr: 'stack.push(kid)' },
  { id: 'endifl', ind: 2, py: null,                                  ocr: 'endif' },
  { id: 'endw',   ind: 1, py: null,                                  ocr: 'endwhile' }
];
lines.inOrderIter = [
  STACK,
  { id: 'cur',    ind: 1, py: 'current = {root}',                    ocr: 'current = root' },
  { id: 'while',  ind: 1, py: 'while current is not None or not stack.is_empty():', ocr: 'while current != null or stack.isEmpty() == false' },
  { id: 'inner',  ind: 2, py: 'while current is not None:',          ocr: 'while current != null' },
  { id: 'push',   ind: 3, py: 'stack.push(current)',                 ocr: 'stack.push(current)' },
  { id: 'gol',    ind: 3, py: 'current = {child}(current, True)',    ocr: 'current = child(current, true)' },
  { id: 'endin',  ind: 2, py: null,                                  ocr: 'endwhile' },
  { id: 'pop',    ind: 2, py: 'current = stack.pop()',               ocr: 'current = stack.pop()' },
  { id: 'print',  ind: 2, py: 'print({values}[current])',            ocr: 'print(values[current])' },
  { id: 'gor',    ind: 2, py: 'current = {child}(current, False)',   ocr: 'current = child(current, false)' },
  { id: 'endw',   ind: 1, py: null,                                  ocr: 'endwhile' }
];
lines.postOrderIter = [
  STACK,
  { id: 'cur',    ind: 1, py: 'current = {root}',                    ocr: 'current = root' },
  { id: 'last',   ind: 1, py: 'last = None',                         ocr: 'last = null' },
  { id: 'while',  ind: 1, py: 'while current is not None or not stack.is_empty():', ocr: 'while current != null or stack.isEmpty() == false' },
  { id: 'ifc',    ind: 2, py: 'if current is not None:',             ocr: 'if current != null then' },
  { id: 'push',   ind: 3, py: 'stack.push(current)',                 ocr: 'stack.push(current)' },
  { id: 'gol',    ind: 3, py: 'current = {child}(current, True)',    ocr: 'current = child(current, true)' },
  { id: 'else',   ind: 2, py: 'else:',                               ocr: 'else' },
  { id: 'peek',   ind: 3, py: 'top_node = stack.peek()',             ocr: 'topNode = stack.peek()' },
  { id: 'cr',     ind: 3, py: 'right = {child}(top_node, False)',    ocr: 'right = child(topNode, false)' },
  { id: 'ifr',    ind: 3, py: 'if right is not None and right != last:', ocr: 'if right != null and right != last then' },
  { id: 'gor',    ind: 4, py: 'current = right',                     ocr: 'current = right' },
  { id: 'elser',  ind: 3, py: 'else:',                               ocr: 'else' },
  { id: 'print',  ind: 4, py: 'print({values}[top_node])',           ocr: 'print(values[topNode])' },
  { id: 'pop',    ind: 4, py: 'last = stack.pop()',                  ocr: 'last = stack.pop()' },
  { id: 'endifr', ind: 3, py: null,                                  ocr: 'endif' },
  { id: 'endifc', ind: 2, py: null,                                  ocr: 'endif' },
  { id: 'endw',   ind: 1, py: null,                                  ocr: 'endwhile' }
];

/* ---------- generators ---------- */
const start = (S) => { S.visited = []; S.output = []; };
const showStack = (st) => `[${st.join(', ')}]`;
const emit = (S, n) => { S.output.push(S.values[n]); S.visited.push(n); };
const at = (n) => (n === null || n === undefined ? undefined : { node: n });
const val = (S, n) => S.values[n];

/** The pure version of child(), for drawing the tree from the matrix. */
export function childOf(S, node, goLeft) {
  for (let j = 0; j < S.size; j++) if (S.matrix[node][j] === 1 && less(S.values[j], S.values[node]) === goLeft) return j;
  return null;
}

function* childGen(S, L, node, goLeft) {
  const side = goLeft ? 'left' : 'right';
  yield { line: 'def', msg: `Call child(${node}, ${goLeft ? 'True' : 'False'}). Look along row ${node} of the matrix for a 1 in a column whose value is ${goLeft ? 'smaller' : 'not smaller'} than ${val(S, node)}.`, hl: at(node) };
  for (let j = 0; j < S.size; j++) {
    yield { line: 'for', msg: `column is ${j}.`, hl: { node, cell: [node, j] } };
    L.column = j;
    const edge = S.matrix[node][j] === 1;
    const match = edge && less(S.values[j], S.values[node]) === goLeft;
    yield { line: 'match', msg: !edge ? `matrix[${node}][${j}] is 0, so there is no edge to ${j}.` : match ? `matrix[${node}][${j}] is 1 and ${val(S, j)} is ${goLeft ? 'smaller' : 'not smaller'} than ${val(S, node)}, so ${j} is the ${side} child.` : `matrix[${node}][${j}] is 1, but ${val(S, j)} is on the other side of ${val(S, node)}, so it is not the ${side} child.`, hl: { node, cell: [node, j] } };
    if (match) {
      yield { line: 'ret', msg: `Return ${j}.`, hl: { node, cell: [node, j] } };
      return { msg: '', ret: j };
    }
  }
  yield { line: 'none', msg: `No column matched, so there is no ${side} child. Return None.`, hl: at(node) };
  return { msg: '', ret: null };
}
/** child() as a step-through frame called from line `from`. */
const ask = (S, L, from, node, goLeft) => call(from, 'child', (CL) => childGen(S, CL, node, goLeft), [node, goLeft]);

function* insert(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call insert(${v}). We want to add ${v} to the tree, in the right place.` };
  let node = 0;
  yield { line: 'node', msg: 'Look for a free node number, starting at 0.', hl: at(node) };
  L.node = node;
  for (;;) {
    const used = node < S.size && S.values[node] !== null;
    yield { line: 'find', msg: node >= S.size ? `${node} is past the end of the arrays, so there is no free node number.` : used ? `Node number ${node} already holds ${S.values[node]}, so it is taken.` : `Node number ${node} is free.`, hl: node < S.size ? { node } : undefined };
    if (!used) break;
    yield { line: 'inc', msg: `Try ${node + 1}.` };
    node++; L.node = node;
  }
  const full = node === S.size;
  yield { line: 'full', msg: full ? `Every node number is in use, so there is no room for ${v}.` : `Node number ${node} is within the matrix, so there is room.` };
  if (full) {
    yield { line: 'raise', msg: 'There is no space in the matrix, so raise an exception. It ends insert().', error: true };
    throw raise('No space in the matrix', `Exception: No space in the matrix. Every node number is in use, so ${v} was not added.`);
  }
  yield { line: 'setv', msg: `Store ${v} as the value of node ${node}.`, hl: at(node) };
  S.values[node] = v;
  const empty = S.root === null;
  yield { line: 'isroot', msg: empty ? 'The tree has no root yet, so it is empty.' : `The tree already has a root, node ${S.root}, so it is not empty.` };
  if (empty) {
    yield { line: 'setroot', msg: `Make node ${node} the root. ${v} is the first item, so it goes at the top.`, hl: at(node) };
    S.root = node;
    return { msg: `Inserted ${v}.` };
  }
  let cur = S.root;
  yield { line: 'cur', msg: 'Start at the root. current is the node we are looking at.', hl: at(cur) };
  L.current = cur;
  yield { line: 'placed', msg: 'placed records whether the new node has been joined on yet. It has not.' };
  L.placed = false;
  while (!L.placed) {
    yield { line: 'while', msg: 'placed is false, so the new node has not been joined on. Keep going.', hl: at(cur) };
    const left = less(v, S.values[cur]);
    yield { line: 'dir', msg: `Is ${v} less than ${S.values[cur]}? ${left ? 'Yes, so go_left is True.' : 'No, so go_left is False.'}`, hl: at(cur) };
    L.go_left = left;
    yield { line: 'next', msg: `Ask child() for the ${left ? 'left' : 'right'} child of node ${cur}.`, hl: at(cur) };
    const nxt = yield* ask(S, L, 'next', cur, left);
    L.next_node = nxt;
    yield { line: 'next', msg: nxt === null ? `child() returned None: there is no ${left ? 'left' : 'right'} child.` : `child() returned ${nxt}.`, hl: at(cur) };
    yield { line: 'isnone', msg: nxt === null ? `next_node is empty, so the ${left ? 'left' : 'right'} place is free.` : `next_node is ${nxt}, so that place is taken.`, hl: at(cur) };
    if (nxt === null) {
      yield { line: 'link', msg: `Put a 1 in row ${cur}, column ${node}: node ${cur} now has node ${node} as a child.`, hl: { node: cur, cell: [cur, node] } };
      S.matrix[cur][node] = 1;
      yield { line: 'done', msg: 'The new node is joined on, so placed becomes True.', hl: at(node) };
      L.placed = true;
    } else {
      yield { line: 'move', msg: `Move down: current becomes node ${nxt}.`, hl: at(nxt) };
      cur = nxt; L.current = cur;
    }
  }
  yield { line: 'while', msg: 'placed is true, so the loop ends.' };
  return { msg: `Inserted ${v}.` };
}

function* search(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call search(${v}). We want to know whether ${v} is in the tree.` };
  let cur = S.root;
  yield { line: 'cur', msg: 'Start at the root.', hl: at(cur) };
  L.current = cur;
  for (;;) {
    yield { line: 'while', msg: cur === null ? 'current is empty, so there is nowhere left to look. Stop.' : 'current is not empty, so keep looking.', hl: at(cur) };
    if (cur === null) break;
    yield { line: 'eq', msg: `Is ${v} equal to ${val(S, cur)}?`, hl: at(cur) };
    if (same(v, val(S, cur))) {
      yield { line: 'rett', msg: `Yes, so ${v} is in the tree. Return true.`, hl: at(cur) };
      return { msg: `Found ${v}.`, ret: true };
    }
    const left = less(v, val(S, cur));
    yield { line: 'step', msg: `No. ${v} is ${left ? 'less' : 'not less'} than ${val(S, cur)}, so ask child() for the ${left ? 'left' : 'right'} child.`, hl: at(cur) };
    cur = yield* ask(S, L, 'step', cur, left);
    L.current = cur;
  }
  yield { line: 'retf', msg: `We ran off the bottom of the tree without finding ${v}. Return false.` };
  return { msg: `${v} is not in the tree.`, ret: false };
}

function* del(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call delete(${v}). We want to remove ${v} from the tree.` };
  let parent = null;
  yield { line: 'par', msg: 'parent will follow one step behind current. It starts empty.' };
  L.parent = parent;
  let cur = S.root;
  yield { line: 'cur', msg: 'Start at the root.', hl: at(cur) };
  L.current = cur;
  for (;;) {
    const found = cur !== null && same(v, val(S, cur));
    yield { line: 'find', msg: cur === null ? 'current is empty, so we have run off the bottom of the tree. Stop looking.' : found ? `Node ${cur} holds ${val(S, cur)}, which is ${v}. Stop looking.` : `Node ${cur} holds ${val(S, cur)}, not ${v}. Keep looking.`, hl: at(cur) };
    if (cur === null || found) break;
    yield { line: 'step', msg: `parent moves to where current is: node ${cur}.`, hl: at(cur) };
    parent = cur; L.parent = parent;
    const left = less(v, val(S, cur));
    yield { line: 'go', msg: `${v} is ${left ? 'less' : 'not less'} than ${val(S, cur)}, so ask child() for the ${left ? 'left' : 'right'} child.`, hl: at(cur) };
    cur = yield* ask(S, L, 'go', cur, left); L.current = cur;
  }
  yield { line: 'miss', msg: cur === null ? `${v} was not found.` : `${v} was found at node ${cur}.`, hl: at(cur) };
  if (cur === null) {
    yield { line: 'retf', msg: `${v} is not in the tree, so there is nothing to delete. Return false.` };
    return { msg: `${v} is not in the tree, so nothing was deleted.`, ret: false };
  }
  yield { line: 'two', msg: 'Does the node have both a left and a right child? Ask child() for each.', hl: at(cur) };
  const l = yield* ask(S, L, 'two', cur, true);
  const r = l !== null ? yield* ask(S, L, 'two', cur, false) : null;
  const two = l !== null && r !== null;
  yield { line: 'two', msg: two ? `Yes, ${v} has two children, so it cannot simply be removed. We swap in the next value up, the smallest in its right subtree.` : `No, ${v} has at most one child, so it can be removed by linking its parent past it.`, hl: at(cur) };
  if (two) {
    yield { line: 'spar', msg: 'parent becomes the node being deleted. It is the successor\'s parent until we move down.', hl: at(cur) };
    parent = cur; L.parent = parent;
    yield { line: 'succ', msg: 'Start the successor at the right child.', hl: at(cur) };
    let succ = yield* ask(S, L, 'succ', cur, false);
    L.successor = succ;
    for (;;) {
      yield { line: 'swhile', msg: `Does node ${succ} have a left child? Ask child().`, hl: at(succ) };
      const sl = yield* ask(S, L, 'swhile', succ, true);
      yield { line: 'swhile', msg: sl !== null ? `Yes, so there is a smaller value further down.` : `No, so ${val(S, succ)} is the smallest. Stop.`, hl: at(succ) };
      if (sl === null) break;
      yield { line: 'spar2', msg: `parent follows the successor: it is now node ${succ}.`, hl: at(succ) };
      parent = succ; L.parent = parent;
      yield { line: 'sgo', msg: 'Move the successor down to its left child.', hl: at(succ) };
      succ = yield* ask(S, L, 'sgo', succ, true); L.successor = succ;
    }
    yield { line: 'copy', msg: `Copy the successor's value, ${val(S, succ)}, over ${v}. Node ${cur} now holds ${val(S, succ)}.`, hl: at(cur) };
    S.values[cur] = S.values[succ];
    yield { line: 'cur2', msg: `current becomes the successor, node ${succ}, which is the node that must now be removed.`, hl: at(succ) };
    cur = succ; L.current = cur;
  }
  yield { line: 'kl', msg: `Ask child() for the left child of node ${cur}.`, hl: at(cur) };
  let kid = yield* ask(S, L, 'kl', cur, true);
  L.kid = kid;
  yield { line: 'kn', msg: kid === null ? 'There is no left child.' : `The left child is node ${kid}.`, hl: at(cur) };
  if (kid === null) {
    yield { line: 'kr', msg: `Ask child() for the right child of node ${cur}.`, hl: at(cur) };
    kid = yield* ask(S, L, 'kr', cur, false); L.kid = kid;
  }
  yield { line: 'isroot', msg: parent === null ? 'parent is empty, so current is the root.' : `parent is node ${parent}.`, hl: at(cur) };
  if (parent === null) {
    yield { line: 'setroot', msg: kid === null ? 'The tree had only one node, so it is now empty.' : `Make node ${kid} the new root.`, hl: at(cur) };
    S.root = kid;
  } else {
    yield { line: 'unl', msg: `Put a 0 in row ${parent}, column ${cur}: parent no longer has current as a child.`, hl: { node: parent, cell: [parent, cur] } };
    S.matrix[parent][cur] = 0;
    yield { line: 'kq', msg: kid === null ? 'There is no kid to reconnect.' : `Node ${kid} has to stay in the tree, so connect it to parent.`, hl: at(parent) };
    if (kid !== null) {
      yield { line: 'lnk', msg: `Put a 1 in row ${parent}, column ${kid}.`, hl: { node: parent, cell: [parent, kid] } };
      S.matrix[parent][kid] = 1;
    }
  }
  yield { line: 'ck', msg: kid === null ? 'There is no kid, so there is no edge from current to remove.' : `Node ${kid} is no longer below current, so that edge has to go.`, hl: at(cur) };
  if (kid !== null) {
    yield { line: 'cc', msg: `Put a 0 in row ${cur}, column ${kid}.`, hl: { node: cur, cell: [cur, kid] } };
    S.matrix[cur][kid] = 0;
  }
  yield { line: 'clr', msg: `Empty the value of node ${cur}, so that its number can be used again.`, hl: at(cur) };
  S.values[cur] = null;
  yield { line: 'rett', msg: 'Return true.' };
  return { msg: `Deleted ${v}.`, ret: true };
}

/** How the recursive traversals read the matrix (see walk in tree-shared.js). A place is a node number, or null. */
const A = {
  param: 'node',
  start,
  root: (S) => S.root,
  arg: (S, n) => n,
  hl: (S, n) => at(n),
  empty: (S, n) => n === null,
  ifMsg: (S, n) => (n === null ? 'node is empty, so there is nothing to do. Return to the caller.' : `node is ${n}. It holds ${val(S, n)}.`),
  value: val,
  visit: emit,
  *child(S, n, part) {
    yield { line: part, msg: `First ask child() for the ${part} child of node ${n}.`, hl: at(n) };
    return yield* ask(S, null, part, n, part === 'left');
  },
  callMsg: (S, c, part, name) => `child() returned ${c === null ? 'None' : c}. Call ${name} on it.`
};

function* preOrderIter(S, L) {
  start(S);
  const st = [];
  yield { line: 'def', msg: 'Call pre_order_iterative(). There is no recursion: a stack of node numbers still to visit does that job.' };
  yield { line: 'stack', msg: 'Make an empty stack.' };
  L.stack = showStack(st);
  yield { line: 'if', msg: S.root === null ? 'The tree is empty, so there is nothing to push.' : `The tree has a root, node ${S.root}.`, hl: at(S.root) };
  if (S.root !== null) {
    yield { line: 'push0', msg: `Push the root, node ${S.root}, onto the stack.`, hl: at(S.root) };
    st.push(S.root); L.stack = showStack(st);
  }
  for (;;) {
    yield { line: 'while', msg: st.length ? 'The stack is not empty, so there is still a node to visit.' : 'The stack is empty, so every node has been visited. The loop ends.' };
    if (!st.length) break;
    yield { line: 'pop', msg: `Pop the top of the stack: node ${st[st.length - 1]}.`, hl: at(st[st.length - 1]) };
    const n = st.pop(); L.node = n; L.stack = showStack(st);
    yield { line: 'print', msg: `Output ${val(S, n)}.`, hl: at(n) };
    emit(S, n);
    for (const left of [false, true]) {
      yield { line: left ? 'kl' : 'kr', msg: `Ask child() for the ${left ? 'left' : 'right'} child of node ${n}.`, hl: at(n) };
      const k = yield* ask(S, L, left ? 'kl' : 'kr', n, left);
      L.kid = k;
      yield { line: left ? 'ifl' : 'ifr', msg: k === null ? `There is no ${left ? 'left' : 'right'} child.` : `The ${left ? 'left' : 'right'} child is node ${k}.`, hl: at(n) };
      if (k !== null) {
        yield { line: left ? 'pushl' : 'pushr', msg: left ? `Push node ${k}.` : `Push node ${k}. It goes in first so that the left child is on top and comes out first.`, hl: at(k) };
        st.push(k); L.stack = showStack(st);
      }
    }
  }
  return { msg: outputMsg('preOrder', S) };
}

function* breadthFirst(S, L) {
  start(S);
  const q = [];
  yield { line: 'def', msg: 'Call breadth_first(). A queue holds the node numbers still to visit.' };
  yield { line: 'queue', msg: 'Make an empty queue.' };
  L.queue = showStack(q);
  yield { line: 'if', msg: S.root === null ? 'The tree is empty, so there is nothing to enqueue.' : `The tree has a root, node ${S.root}.`, hl: at(S.root) };
  if (S.root !== null) {
    yield { line: 'enq0', msg: `Enqueue the root, node ${S.root}.`, hl: at(S.root) };
    q.push(S.root); L.queue = showStack(q);
  }
  for (;;) {
    yield { line: 'while', msg: q.length ? 'The queue is not empty, so there is still a node to visit.' : 'The queue is empty, so every node has been visited. The loop ends.' };
    if (!q.length) break;
    yield { line: 'deq', msg: `Dequeue the node at the front: node ${q[0]}.`, hl: at(q[0]) };
    const n = q.shift(); L.node = n; L.queue = showStack(q);
    yield { line: 'print', msg: `Output ${val(S, n)}.`, hl: at(n) };
    emit(S, n);
    for (const left of [true, false]) {
      const k = left ? 'l' : 'r';
      yield { line: 'k' + k, msg: `Ask child() for the ${left ? 'left' : 'right'} child of node ${n}.`, hl: at(n) };
      const kid = yield* ask(S, L, 'k' + k, n, left);
      L.kid = kid;
      yield { line: 'if' + k, msg: kid === null ? `There is no ${left ? 'left' : 'right'} child.` : `The ${left ? 'left' : 'right'} child is node ${kid}.`, hl: at(n) };
      if (kid !== null) {
        yield { line: 'enq' + k, msg: `Enqueue node ${kid} at the back of the queue.`, hl: at(kid) };
        q.push(kid); L.queue = showStack(q);
      }
    }
  }
  return { msg: outputMsg('breadthFirst', S) };
}

function* inOrderIter(S, L) {
  start(S);
  const st = [];
  yield { line: 'def', msg: 'Call in_order_iterative(). A stack of the nodes we have passed on the way down replaces the recursion.' };
  yield { line: 'stack', msg: 'Make an empty stack.' };
  L.stack = showStack(st);
  let cur = S.root;
  yield { line: 'cur', msg: 'Start at the root.', hl: at(cur) };
  L.current = cur;
  for (;;) {
    yield { line: 'while', msg: cur !== null ? 'current is not empty, so there is a node to go down from.' : st.length ? 'current is empty but the stack is not, so there are nodes still waiting.' : 'current is empty and so is the stack, so every node has been visited. The loop ends.', hl: at(cur) };
    if (cur === null && !st.length) break;
    for (;;) {
      yield { line: 'inner', msg: cur === null ? 'current is empty: there is nothing further left.' : 'current is not empty, so go as far left as possible.', hl: at(cur) };
      if (cur === null) break;
      yield { line: 'push', msg: `Push node ${cur}. We will come back to it once its left side is done.`, hl: at(cur) };
      st.push(cur); L.stack = showStack(st);
      yield { line: 'gol', msg: `Ask child() for the left child of node ${cur}.`, hl: at(cur) };
      cur = yield* ask(S, L, 'gol', cur, true); L.current = cur;
    }
    yield { line: 'pop', msg: `Pop the top of the stack: node ${st[st.length - 1]}. Its left side is finished.`, hl: at(st[st.length - 1]) };
    cur = st.pop(); L.current = cur; L.stack = showStack(st);
    yield { line: 'print', msg: `Output ${val(S, cur)}.`, hl: at(cur) };
    emit(S, cur);
    yield { line: 'gor', msg: `Ask child() for the right child of node ${cur}.`, hl: at(cur) };
    cur = yield* ask(S, L, 'gor', cur, false); L.current = cur;
  }
  return { msg: outputMsg('inOrder', S) };
}

function* postOrderIter(S, L) {
  start(S);
  const st = [];
  yield { line: 'def', msg: 'Call post_order_iterative(). A stack replaces the recursion, and last remembers the node we just finished.' };
  yield { line: 'stack', msg: 'Make an empty stack.' };
  L.stack = showStack(st);
  let cur = S.root;
  yield { line: 'cur', msg: 'Start at the root.', hl: at(cur) };
  L.current = cur;
  let last = null;
  yield { line: 'last', msg: 'No node has been finished yet, so last is empty.' };
  L.last = last;
  for (;;) {
    yield { line: 'while', msg: cur !== null ? 'current is not empty, so keep going.' : st.length ? 'current is empty but the stack is not, so there are nodes waiting.' : 'current is empty and so is the stack, so every node has been visited. The loop ends.', hl: at(cur) };
    if (cur === null && !st.length) break;
    yield { line: 'ifc', msg: cur !== null ? 'current is not empty, so go down the left side first.' : 'current is empty, so look at the node on top of the stack.', hl: at(cur) };
    if (cur !== null) {
      yield { line: 'push', msg: `Push node ${cur}.`, hl: at(cur) };
      st.push(cur); L.stack = showStack(st);
      yield { line: 'gol', msg: `Ask child() for the left child of node ${cur}.`, hl: at(cur) };
      cur = yield* ask(S, L, 'gol', cur, true); L.current = cur;
    } else {
      yield { line: 'else', msg: 'Nothing further left.' };
      const top = st[st.length - 1];
      yield { line: 'peek', msg: `Look at the top of the stack without removing it: node ${top}.`, hl: at(top) };
      L.top_node = top;
      yield { line: 'cr', msg: `Ask child() for the right child of node ${top}.`, hl: at(top) };
      const right = yield* ask(S, L, 'cr', top, false);
      L.right = right;
      const go = right !== null && right !== last;
      yield { line: 'ifr', msg: right === null ? `Node ${top} has no right child, so there is nothing to do on the right.` : right === last ? `Node ${right} is the node we just finished, so the right side is done.` : `Node ${right} has not been visited yet.`, hl: at(top) };
      if (go) {
        yield { line: 'gor', msg: `Move to node ${right}.`, hl: at(top) };
        cur = right; L.current = cur;
      } else {
        yield { line: 'elser', msg: 'Both sides are finished, so this node can be output.', hl: at(top) };
        yield { line: 'print', msg: `Output ${val(S, top)}.`, hl: at(top) };
        emit(S, top);
        yield { line: 'pop', msg: `Pop node ${top} off the stack and remember it in last.`, hl: at(top) };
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
        { ind: 2, text: 'self.values = [None] * max_size' },
        { ind: 2, text: 'self.matrix = [[0] * max_size for _ in range(max_size)]' },
        { ind: 2, text: 'self.root = None' },
        { ind: 0, text: `my_tree = BinaryTree(${SIZE})` }]
      : [{ ind: 0, text: `max_size = ${SIZE}` },
        { ind: 0, text: 'values = [None] * max_size' },
        { ind: 0, text: 'matrix = [[0] * max_size for _ in range(max_size)]' },
        { ind: 0, text: 'root = None' }];
  }
  return style === 'oop'
    ? [{ ind: 0, text: 'class BinaryTree' },
      { ind: 1, text: `private array values[${SIZE}]` },
      { ind: 1, text: `private array matrix[${SIZE}, ${SIZE}]` },
      { ind: 1, text: 'private maxSize' },
      { ind: 1, text: 'private root' },
      { ind: 1, text: 'public procedure new()' },
      { ind: 2, text: `maxSize = ${SIZE}` },
      { ind: 2, text: 'root = null' },
      { ind: 1, text: 'endprocedure' },
      { ind: 0, text: 'endclass' },
      { ind: 0, text: 'myTree = new BinaryTree()' }]
    : [{ ind: 0, text: `global maxSize = ${SIZE}` },
      { ind: 0, text: `global array values[${SIZE}]` },
      { ind: 0, text: `global array matrix[${SIZE}, ${SIZE}]` },
      { ind: 0, text: 'global root = null' }];
}

/* The matrix under the tree: a header row and column of node numbers and values, then a 0 or 1 in every cell. */
const C = 30, HW = 70;
function drawMatrix({ g, S }) {
  const M = S.matrixState, h = S.mhl, top = 0;
  const x0 = HW, y0 = top + 46;
  for (let j = 0; j < M.size; j++) {
    const x = x0 + j * C;
    g.text(x + C / 2 - 1, top + 6, j, 'idx');
    g.rect(x, top + 14, C - 2, 26, 'mhead' + (M.values[j] === null ? ' empty' : '') + (h.node === j ? ' hl' : ''));
    if (M.values[j] !== null) g.text(x + C / 2 - 1, top + 27, M.values[j], 'mtxt');
  }
  for (let i = 0; i < M.size; i++) {
    const y = y0 + i * C;
    g.text(10, y + C / 2 - 1, i, 'idx');
    g.rect(24, y, HW - 30, C - 2, 'mhead' + (M.values[i] === null ? ' empty' : '') + (h.node === i ? ' hl' : ''));
    if (M.values[i] !== null) g.text(24 + (HW - 30) / 2, y + C / 2 - 1, M.values[i], 'mtxt');
    for (let j = 0; j < M.size; j++) {
      const one = M.matrix[i][j] === 1;
      const hot = h.cell && h.cell[0] === i && h.cell[1] === j;
      g.rect(x0 + j * C, y, C - 2, C - 2, 'mcell' + (one ? ' one' : '') + (hot ? ' hl' : ''));
      g.text(x0 + j * C + C / 2 - 1, y + C / 2 - 1, one ? 1 : 0, 'mnum' + (one ? ' one' : ''));
    }
  }
  return { w: x0 + M.size * C };
}

/** Draws the matrix tree: the tree as circles (worked out from the matrix) with the matrix under it. */
class MatrixTreeView {
  constructor(stage) { this.view = new TreeView(stage, { data: drawMatrix }); }
  build(size) { this.view.build(size); }
  render(S, convention, hl, opts) {
    const nodes = {};
    const walk = (n) => {
      if (n === null || nodes[n + 1]) return;
      const l = childOf(S, n, true), r = childOf(S, n, false);
      nodes[n + 1] = { id: n + 1, data: S.values[n], left: l === null ? null : l + 1, right: r === null ? null : r + 1 };
      walk(l); walk(r);
    };
    walk(S.root);
    const h = hl && typeof hl === 'object' ? hl : { node: hl };
    const hasNode = typeof h.node === 'number' && nodes[h.node + 1];
    const T = { size: S.size, root: S.root === null ? null : S.root + 1, nodes, fresh: null, output: S.output, visited: S.visited.map((n) => n + 1), matrixState: S, mhl: h };
    this.view.render(T, convention, hasNode ? h.node + 1 : null, opts);
  }
}

const convention = {
  id: 'default',
  init() {
    return { size: SIZE, values: Array(SIZE).fill(null), matrix: Array.from({ length: SIZE }, () => Array(SIZE).fill(0)), root: null, output: [], visited: [] };
  },
  setup: withStack(setup, SIZE),
  ops: makeOps(OP_META, lines, { insert, search, delete: del, ...traversals(A), preOrderIter, inOrderIter, postOrderIter, breadthFirst, child: childGen })
};

export const binaryTreeMatrix = {
  ...treeDescriptor(OP_META, A),
  id: 'bstmatrix',
  label: 'Adjacency matrix',
  title: 'Binary search tree (adjacency matrix)',
  /** The values in the tree (Search and Delete with an empty box pick one of these). */
  values: (S) => S.values.filter((v) => v !== null),
  conventions: { default: convention },
  convention: () => convention,
  createView: (stage) => new MatrixTreeView(stage),
  vars: (S) => [['root', S.root], ['max_size', S.size]]
};
