/* Binary search tree made of linked nodes (data, left, right) with a root pointer.

   Insert and search use a loop and walk down from the root. The three traversals are recursive:
   each call is a step-through frame (see call.js), so the call stack card shows the recursion
   growing and shrinking. Output from the traversals is collected in S.output.

   The drawing has room for five levels, so inserting a node on a sixth is refused.
   State: { root: id|null, nextId, nodes: { id: { id, data, left, right } }, fresh: id|null,
            output: [data...], visited: [id...] }. */

import { RAISE } from './stack-shared.js';
import { call } from './call.js';
import { TreeView } from '../tree-view.js';

const MAX_DEPTH = 4;      // depths 0 to 4 are five levels

const OP_ORDER = ['insert', 'search', 'preOrder', 'inOrder', 'postOrder'];
const OP_META = {
  insert:    { label: 'Insert',    name: { py: 'insert',     ocr: 'insert' },    kind: 'procedure', params: ['value'], locals: ['new_node', 'current', 'placed'], assigns: ['root'] },
  search:    { label: 'Search',    name: { py: 'search',     ocr: 'search' },    kind: 'function',  params: ['value'], locals: ['current'], assigns: [] },
  preOrder:  { label: 'Pre-order', name: { py: 'pre_order',  ocr: 'preOrder' },  kind: 'procedure', params: ['node'], rootArg: true, assigns: [] },
  inOrder:   { label: 'In-order',  name: { py: 'in_order',   ocr: 'inOrder' },   kind: 'procedure', params: ['node'], rootArg: true, assigns: [] },
  postOrder: { label: 'Post-order', name: { py: 'post_order', ocr: 'postOrder' }, kind: 'procedure', params: ['node'], rootArg: true, assigns: [] },
  // the Node constructor, called by insert (__init__ in Python, new in ERL, whose parameter is pData)
  nodeInit:  { label: 'Node', name: { py: '__init__', ocr: 'new' }, kind: 'procedure', ctor: true, params: ['data'], ocrParams: ['pData'], assigns: [] }
};

const lines = {
  insert: [
    { id: 'new',      ind: 1, py: 'new_node = Node(value)',           ocr: 'newNode = new Node(value)' },
    { id: 'if',       ind: 1, py: 'if {root} is None:',               ocr: 'if root == null then' },
    { id: 'setroot',  ind: 2, py: '{root} = new_node',                ocr: 'root = newNode' },
    { id: 'else',     ind: 1, py: 'else:',                            ocr: 'else' },
    { id: 'cur',      ind: 2, py: 'current = {root}',                 ocr: 'current = root' },
    { id: 'placed',   ind: 2, py: 'placed = False',                   ocr: 'placed = false' },
    { id: 'while',    ind: 2, py: 'while not placed:',                ocr: 'while placed == false' },
    { id: 'lt',       ind: 3, py: 'if value < current.data:',         ocr: 'if value < current.data then' },
    { id: 'lnull',    ind: 4, py: 'if current.left is None:',         ocr: 'if current.left == null then' },
    { id: 'setl',     ind: 5, py: 'current.left = new_node',          ocr: 'current.left = newNode' },
    { id: 'placedl',  ind: 5, py: 'placed = True',                    ocr: 'placed = true' },
    { id: 'elsel',    ind: 4, py: 'else:',                            ocr: 'else' },
    { id: 'gol',      ind: 5, py: 'current = current.left',           ocr: 'current = current.left' },
    { id: 'endl',     ind: 4, py: null,                               ocr: 'endif' },
    { id: 'elseo',    ind: 3, py: 'else:',                            ocr: 'else' },
    { id: 'rnull',    ind: 4, py: 'if current.right is None:',        ocr: 'if current.right == null then' },
    { id: 'setr',     ind: 5, py: 'current.right = new_node',         ocr: 'current.right = newNode' },
    { id: 'placedr',  ind: 5, py: 'placed = True',                    ocr: 'placed = true' },
    { id: 'elser',    ind: 4, py: 'else:',                            ocr: 'else' },
    { id: 'gor',      ind: 5, py: 'current = current.right',          ocr: 'current = current.right' },
    { id: 'endr',     ind: 4, py: null,                               ocr: 'endif' },
    { id: 'endo',     ind: 3, py: null,                               ocr: 'endif' },
    { id: 'endw',     ind: 2, py: null,                               ocr: 'endwhile' },
    { id: 'endroot',  ind: 1, py: null,                               ocr: 'endif' }
  ],
  search: [
    { id: 'cur',      ind: 1, py: 'current = {root}',                 ocr: 'current = root' },
    { id: 'while',    ind: 1, py: 'while current is not None:',       ocr: 'while current != null' },
    { id: 'eq',       ind: 2, py: 'if value == current.data:',        ocr: 'if value == current.data then' },
    { id: 'rett',     ind: 3, py: 'return True',                      ocr: 'return true' },
    { id: 'lt',       ind: 2, py: 'elif value < current.data:',       ocr: 'elseif value < current.data then' },
    { id: 'gol',      ind: 3, py: 'current = current.left',           ocr: 'current = current.left' },
    { id: 'else',     ind: 2, py: 'else:',                            ocr: 'else' },
    { id: 'gor',      ind: 3, py: 'current = current.right',          ocr: 'current = current.right' },
    { id: 'endif',    ind: 2, py: null,                               ocr: 'endif' },
    { id: 'endw',     ind: 1, py: null,                               ocr: 'endwhile' },
    { id: 'retf',     ind: 1, py: 'return False',                     ocr: 'return false' }
  ],
  nodeInit: [
    { id: 'data',  ind: 1, py: 'self.data = data',   ocr: 'data = pData' },
    { id: 'left',  ind: 1, py: 'self.left = None',   ocr: 'left = null' },
    { id: 'right', ind: 1, py: 'self.right = None',  ocr: 'right = null' }
  ]
};
// the traversals differ only in the order of their three steps
const walkLines = (fn, ocrFn, order) => {
  const step = {
    print: { id: 'print', ind: 2, py: 'print(node.data)', ocr: 'print(node.data)' },
    left:  { id: 'left',  ind: 2, py: `{${fn}}(node.left)`,  ocr: `${ocrFn}(node.left)` },
    right: { id: 'right', ind: 2, py: `{${fn}}(node.right)`, ocr: `${ocrFn}(node.right)` }
  };
  return [
    { id: 'if', ind: 1, py: 'if node is not None:', ocr: 'if node != null then' },
    ...order.map((k) => step[k]),
    { id: 'end', ind: 1, py: null, ocr: 'endif' }
  ];
};
lines.preOrder = walkLines('pre_order', 'preOrder', ['print', 'left', 'right']);
lines.inOrder = walkLines('in_order', 'inOrder', ['left', 'print', 'right']);
lines.postOrder = walkLines('post_order', 'postOrder', ['left', 'right', 'print']);

/* ---------- helpers ---------- */
const ref = (S, id) => (id === null || id === undefined ? null : `Node(${S.nodes[id].data})`);
/** Numbers compare as numbers, anything else as text. */
const num = (v) => (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : v);
const less = (a, b) => { const x = num(a), y = num(b); return typeof x === typeof y ? x < y : String(x) < String(y); };
const same = (a, b) => num(a) === num(b);
const depthOf = (S, id) => {
  let d = 0;
  for (let c = S.root; c !== null && c !== id; d++) c = less(S.nodes[id].data, S.nodes[c].data) ? S.nodes[c].left : S.nodes[c].right;
  return d;
};
/** Tidy the picture at the start of an operation. */
const start = (S) => { S.fresh = null; S.visited = []; S.output = []; };

/** The Node constructor. The empty node exists as soon as it is called; __init__ then fills it in. */
function* nodeInit(S, L, v) {
  yield { line: 'def', msg: `Node(${v}) makes a new, empty node and runs its constructor, passing in ${v}.` };
  const id = S.nextId++;
  S.nodes[id] = { id };
  S.fresh = id;
  yield { line: 'data', msg: `Store ${v} in the node's data.`, hl: id };
  S.nodes[id].data = v;
  yield { line: 'left', msg: 'Set left to empty, because there is no node on the left yet.', hl: id };
  S.nodes[id].left = null;
  yield { line: 'right', msg: 'Set right to empty, because there is no node on the right yet.', hl: id };
  S.nodes[id].right = null;
  return { msg: '', ret: id };
}

function* insert(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call insert(${v}). We want to add ${v} to the tree, in the right place.` };
  yield { line: 'new', msg: `Create a new node holding ${v}, by calling the Node constructor.` };
  const id = yield* call('new', 'nodeInit', nodeInit(S, L, v), [v]);
  L.new_node = ref(S, id);
  yield { line: 'new', msg: `The constructor has finished, so new_node now refers to the new node holding ${v}.`, hl: id };
  const empty = S.root === null;
  yield { line: 'if', msg: empty ? 'The tree has no root yet, so it is empty.' : `The tree already has a root, ${S.nodes[S.root].data}, so it is not empty.` };
  if (empty) {
    yield { line: 'setroot', msg: `Make the new node the root. ${v} is the first item, so it goes at the top.`, hl: id };
    S.root = id;
    S.fresh = null;
    return { msg: `Inserted ${v}.` };
  }
  let cur = S.root;
  yield { line: 'cur', msg: 'Start at the root. current is the node we are looking at.', hl: cur };
  L.current = ref(S, cur);
  yield { line: 'placed', msg: 'placed records whether the new node has been put in its place yet. It has not.' };
  L.placed = false;
  while (!L.placed) {
    yield { line: 'while', msg: 'placed is false, so the new node has not been placed. Keep going.', hl: cur };
    const n = S.nodes[cur];
    const left = less(v, n.data);
    yield { line: 'lt', msg: left ? `Is ${v} less than ${n.data}? Yes, so it belongs on the left.` : `Is ${v} less than ${n.data}? No, so it belongs on the right.`, hl: cur };
    const side = left ? 'left' : 'right';
    const L1 = left ? { place: 'setl', done: 'placedl', test: 'lnull', go: 'gol' } : { place: 'setr', done: 'placedr', test: 'rnull', go: 'gor' };
    yield { line: L1.test, msg: n[side] === null ? `Is there a node on the ${side} of ${n.data}? No, the ${side} is empty.` : `Is there a node on the ${side} of ${n.data}? Yes, it holds ${S.nodes[n[side]].data}.`, hl: cur };
    if (n[side] === null) {
      if (depthOf(S, cur) + 1 > MAX_DEPTH) {
        yield { line: L1.place, msg: 'The drawing only has room for five levels, so this node cannot be placed.', error: true, hl: cur };
        delete S.nodes[id]; S.fresh = null;       // the unplaced node is thrown away
        return { msg: `The tree can only show five levels, so ${v} was not added.`, error: true };
      }
      yield { line: L1.place, msg: `Put the new node on the ${side} of ${n.data}.`, hl: cur };
      n[side] = id;
      S.fresh = null;
      yield { line: L1.done, msg: 'The new node is in place, so set placed to true.', hl: id };
      L.placed = true;
    } else {
      yield { line: L1.go, msg: `Move down to the ${side}: current becomes the node holding ${S.nodes[n[side]].data}.`, hl: cur };
      cur = n[side];
      L.current = ref(S, cur);
    }
  }
  yield { line: 'while', msg: 'placed is true, so the loop ends.' };
  return { msg: `Inserted ${v}.` };
}

function* search(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call search(${v}). We want to know whether ${v} is in the tree.` };
  let cur = S.root;
  yield { line: 'cur', msg: 'Start at the root.', hl: cur };
  L.current = ref(S, cur);
  for (;;) {
    yield { line: 'while', msg: cur === null ? 'current is empty, so there is nowhere left to look. Stop.' : 'current is not empty, so keep looking.', hl: cur };
    if (cur === null) break;
    const n = S.nodes[cur];
    yield { line: 'eq', msg: `Is ${v} equal to ${n.data}?`, hl: cur };
    if (same(v, n.data)) {
      yield { line: 'rett', msg: `Yes, so ${v} is in the tree. Return true.`, hl: cur };
      return { msg: `Found ${v}.`, ret: true };
    }
    const left = less(v, n.data);
    yield { line: 'lt', msg: `No. Is ${v} less than ${n.data}? ${left ? 'Yes, so look on the left.' : 'No, so look on the right.'}`, hl: cur };
    yield { line: left ? 'gol' : 'gor', msg: `Move down to the ${left ? 'left' : 'right'}.`, hl: cur };
    cur = n[left ? 'left' : 'right'];
    L.current = ref(S, cur);
  }
  yield { line: 'retf', msg: `We ran off the bottom of the tree without finding ${v}. Return false.` };
  return { msg: `${v} is not in the tree.`, ret: false };
}

/** One call of a traversal, for the node with this id (null means an empty place). */
const ORDERS = { preOrder: ['print', 'left', 'right'], inOrder: ['left', 'print', 'right'], postOrder: ['left', 'right', 'print'] };
function* walk(key, S, id) {
  const name = OP_META[key].name.py;
  yield { line: 'def', msg: `Call ${name}(${id === null ? 'None' : ref(S, id)}).` };
  yield { line: 'if', msg: id === null ? 'node is empty, so there is nothing to do. Return to the caller.' : `node is not empty. It holds ${S.nodes[id].data}.`, hl: id };
  if (id === null) return { msg: '' };
  const n = S.nodes[id];
  for (const part of ORDERS[key]) {
    if (part === 'print') {
      yield { line: 'print', msg: `Output ${n.data}.`, hl: id };
      S.output.push(n.data);
      S.visited.push(id);
    } else {
      const child = n[part];
      yield { line: part, msg: `Call ${name} on the ${part} child${child === null ? ', which is empty' : `, the node holding ${S.nodes[child].data}`}.`, hl: id };
      yield* call(part, key, walk(key, S, child), [ref(S, child)]);
    }
  }
  return { msg: '' };
}

const TITLES = { preOrder: 'Pre-order', inOrder: 'In-order', postOrder: 'Post-order' };
const traversal = (key) => function* (S, L, id) {
  start(S);
  L.node = ref(S, id);
  yield* walk(key, S, id);
  return { msg: S.output.length ? `${TITLES[key]}: ${S.output.join(', ')}` : 'The tree is empty, so there is nothing to output.' };
};

function setup(lang, style) {
  if (lang === 'py') {
    const node = [
      { ind: 0, text: 'class Node:' },
      { ind: 1, text: 'def __init__(self, data):' },
      { ind: 2, text: 'self.data = data' },
      { ind: 2, text: 'self.left = None' },
      { ind: 2, text: 'self.right = None' }
    ];
    return style === 'oop'
      ? [...node,
        { ind: 0, text: 'class BinaryTree:' },
        { ind: 1, text: 'def __init__(self):' },
        { ind: 2, text: 'self.root = None' },
        { ind: 0, text: 'my_tree = BinaryTree()' }]
      : [...node, { ind: 0, text: 'root = None' }];
  }
  const node = [
    { ind: 0, text: 'class Node' },
    { ind: 1, text: 'public data' },
    { ind: 1, text: 'public left' },
    { ind: 1, text: 'public right' },
    { ind: 1, text: 'public procedure new(pData)' },
    { ind: 2, text: 'data = pData' },
    { ind: 2, text: 'left = null' },
    { ind: 2, text: 'right = null' },
    { ind: 1, text: 'endprocedure' },
    { ind: 0, text: 'endclass' }
  ];
  return style === 'oop'
    ? [...node,
      { ind: 0, text: 'class BinaryTree' },
      { ind: 1, text: 'private root' },
      { ind: 1, text: 'public procedure new()' },
      { ind: 2, text: 'root = null' },
      { ind: 1, text: 'endprocedure' },
      { ind: 0, text: 'endclass' },
      { ind: 0, text: 'myTree = new BinaryTree()' }]
    : [...node, { ind: 0, text: 'global root = null' }];
}

const convention = {
  id: 'default',
  init(size) { return { size, root: null, nextId: 1, nodes: {}, fresh: null, output: [], visited: [] }; },
  setup,
  ops: {
    insert:    { ...OP_META.insert,    lines: lines.insert,    gen: insert },
    search:    { ...OP_META.search,    lines: lines.search,    gen: search },
    preOrder:  { ...OP_META.preOrder,  lines: lines.preOrder,  gen: traversal('preOrder') },
    inOrder:   { ...OP_META.inOrder,   lines: lines.inOrder,   gen: traversal('inOrder') },
    postOrder: { ...OP_META.postOrder, lines: lines.postOrder, gen: traversal('postOrder') },
    nodeInit:  { ...OP_META.nodeInit,  lines: lines.nodeInit,  gen: nodeInit }
  }
};

export const binaryTree = {
  id: 'bst',
  label: 'Binary search tree',
  title: 'Binary search tree',
  noun: 'tree',
  pointerKey: null,
  animates: true,
  noSize: true,
  bounded: false,
  clearLabel: 'Clear tree',
  valueOp: 'insert',
  opOrder: OP_ORDER,
  opMeta: OP_META,
  conventions: { default: convention },
  convention: () => convention,
  createView: (stage) => new TreeView(stage),
  vars: (S) => [['root', ref(S, S.root)]],
  /** A traversal is started with the root, which reads as a node (or None). */
  argText: (S, key, a, lang) => (OP_META[key].rootArg ? (a === null ? (lang === 'py' ? 'None' : 'null') : ref(S, a)) : String(a)),
  maxDepth: MAX_DEPTH
};
export { MAX_DEPTH, less, same, ORDERS };
