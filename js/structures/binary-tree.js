/* Binary search tree made of linked nodes (data, left, right) with a root pointer.

   Insert and search use a loop and walk down from the root. The three traversals are recursive:
   each call is a step-through frame (see call.js), so the call stack card shows the recursion
   growing and shrinking. Output from the traversals is collected in S.output.

   The tree can have up to seven levels (MAX_DEPTH), so inserting a node on an eighth is refused.
   State: { root: id|null, nextId, nodes: { id: { id, data, left, right } }, fresh: id|null,
            output: [data...], visited: [id...] }. */

import { RAISE } from './stack-shared.js';
import { call } from './call.js';
import { TreeView } from '../tree-view.js';

const MAX_DEPTH = 6;      // depths 0 to 6 are seven levels
const LEVELS = 'seven';   // MAX_DEPTH + 1, in words, for messages

const OP_ORDER = ['insert', 'search', 'delete', 'preOrder', 'inOrder', 'postOrder', 'preOrderIter', 'inOrderIter', 'postOrderIter'];
const OP_META = {
  insert:    { label: 'Insert',    name: { py: 'insert',     ocr: 'insert' },    kind: 'procedure', params: ['value'], locals: ['new_node', 'current', 'placed'], assigns: ['root'] },
  search:    { label: 'Search',    name: { py: 'search',     ocr: 'search' },    kind: 'function',  params: ['value'], locals: ['current'], assigns: [] },
  delete:    { label: 'Delete',    name: { py: 'delete',     ocr: 'delete' },    kind: 'function',  params: ['value'], locals: ['parent', 'current', 'successor', 'child'], assigns: ['root'] },
  preOrder:  { label: 'Pre-order', name: { py: 'pre_order',  ocr: 'preOrder' },  kind: 'procedure', params: ['node'], rootArg: true, recursive: true, assigns: [] },
  inOrder:   { label: 'In-order',  name: { py: 'in_order',   ocr: 'inOrder' },   kind: 'procedure', params: ['node'], rootArg: true, recursive: true, assigns: [] },
  postOrder: { label: 'Post-order', name: { py: 'post_order', ocr: 'postOrder' }, kind: 'procedure', params: ['node'], rootArg: true, recursive: true, assigns: [] },
  // the same traversals with a loop and a stack of nodes instead of recursion
  preOrderIter:  { label: 'Pre-order', iterative: true,  name: { py: 'pre_order_iterative',  ocr: 'preOrderIterative' },  kind: 'procedure', params: [], locals: ['stack', 'node'], assigns: [] },
  inOrderIter:   { label: 'In-order', iterative: true,   name: { py: 'in_order_iterative',   ocr: 'inOrderIterative' },   kind: 'procedure', params: [], locals: ['stack', 'current'], assigns: [] },
  postOrderIter: { label: 'Post-order', iterative: true, name: { py: 'post_order_iterative', ocr: 'postOrderIterative' }, kind: 'procedure', params: [], locals: ['stack', 'current', 'last', 'top_node'], assigns: [] },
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

// delete: find the node (remembering its parent), swap in the in-order successor when it has two children,
// then link the parent to the node's only child (or to nothing)
lines.delete = [
  { id: 'par',     ind: 1, py: 'parent = None',                          ocr: 'parent = null' },
  { id: 'cur',     ind: 1, py: 'current = {root}',                       ocr: 'current = root' },
  { id: 'find',    ind: 1, py: 'while current is not None and current.data != value:', ocr: 'while current != null and current.data != value' },
  { id: 'step',    ind: 2, py: 'parent = current',                       ocr: 'parent = current' },
  { id: 'lt',      ind: 2, py: 'if value < current.data:',               ocr: 'if value < current.data then' },
  { id: 'gol',     ind: 3, py: 'current = current.left',                 ocr: 'current = current.left' },
  { id: 'else',    ind: 2, py: 'else:',                                  ocr: 'else' },
  { id: 'gor',     ind: 3, py: 'current = current.right',                ocr: 'current = current.right' },
  { id: 'endlt',   ind: 2, py: null,                                     ocr: 'endif' },
  { id: 'endfind', ind: 1, py: null,                                     ocr: 'endwhile' },
  { id: 'miss',    ind: 1, py: 'if current is None:',                    ocr: 'if current == null then' },
  { id: 'retf',    ind: 2, py: 'return False',                           ocr: 'return false' },
  { id: 'endmiss', ind: 1, py: null,                                     ocr: 'endif' },
  { id: 'two',     ind: 1, py: 'if current.left is not None and current.right is not None:', ocr: 'if current.left != null and current.right != null then' },
  { id: 'spar',    ind: 2, py: 'parent = current',                       ocr: 'parent = current' },
  { id: 'succ',    ind: 2, py: 'successor = current.right',              ocr: 'successor = current.right' },
  { id: 'swhile',  ind: 2, py: 'while successor.left is not None:',      ocr: 'while successor.left != null' },
  { id: 'spar2',   ind: 3, py: 'parent = successor',                     ocr: 'parent = successor' },
  { id: 'sgo',     ind: 3, py: 'successor = successor.left',             ocr: 'successor = successor.left' },
  { id: 'endsw',   ind: 2, py: null,                                     ocr: 'endwhile' },
  { id: 'copy',    ind: 2, py: 'current.data = successor.data',          ocr: 'current.data = successor.data' },
  { id: 'cur2',    ind: 2, py: 'current = successor',                    ocr: 'current = successor' },
  { id: 'endtwo',  ind: 1, py: null,                                     ocr: 'endif' },
  { id: 'chl',     ind: 1, py: 'if current.left is not None:',           ocr: 'if current.left != null then' },
  { id: 'cl',      ind: 2, py: 'child = current.left',                   ocr: 'child = current.left' },
  { id: 'elsech',  ind: 1, py: 'else:',                                  ocr: 'else' },
  { id: 'cr',      ind: 2, py: 'child = current.right',                  ocr: 'child = current.right' },
  { id: 'endch',   ind: 1, py: null,                                     ocr: 'endif' },
  { id: 'isroot',  ind: 1, py: 'if parent is None:',                     ocr: 'if parent == null then' },
  { id: 'setroot', ind: 2, py: '{root} = child',                         ocr: 'root = child' },
  { id: 'isleft',  ind: 1, py: 'elif parent.left is current:',           ocr: 'elseif parent.left == current then' },
  { id: 'setl',    ind: 2, py: 'parent.left = child',                    ocr: 'parent.left = child' },
  { id: 'elseset', ind: 1, py: 'else:',                                  ocr: 'else' },
  { id: 'setr',    ind: 2, py: 'parent.right = child',                   ocr: 'parent.right = child' },
  { id: 'endset',  ind: 1, py: null,                                     ocr: 'endif' },
  { id: 'rett',    ind: 1, py: 'return True',                            ocr: 'return true' }
];

// iterative traversals: a Stack object holds the nodes still to be dealt with
const stk = [
  { id: 'stack', ind: 1, py: 'stack = Stack()', ocr: 'stack = new Stack()' }
];
lines.preOrderIter = [
  ...stk,
  { id: 'if',     ind: 1, py: 'if {root} is not None:',          ocr: 'if root != null then' },
  { id: 'pushr0', ind: 2, py: 'stack.push({root})',              ocr: 'stack.push(root)' },
  { id: 'endif0', ind: 1, py: null,                              ocr: 'endif' },
  { id: 'while',  ind: 1, py: 'while not stack.is_empty():',     ocr: 'while stack.isEmpty() == false' },
  { id: 'pop',    ind: 2, py: 'node = stack.pop()',              ocr: 'node = stack.pop()' },
  { id: 'print',  ind: 2, py: 'print(node.data)',                ocr: 'print(node.data)' },
  { id: 'ifr',    ind: 2, py: 'if node.right is not None:',      ocr: 'if node.right != null then' },
  { id: 'pushr',  ind: 3, py: 'stack.push(node.right)',          ocr: 'stack.push(node.right)' },
  { id: 'endifr', ind: 2, py: null,                              ocr: 'endif' },
  { id: 'ifl',    ind: 2, py: 'if node.left is not None:',       ocr: 'if node.left != null then' },
  { id: 'pushl',  ind: 3, py: 'stack.push(node.left)',           ocr: 'stack.push(node.left)' },
  { id: 'endifl', ind: 2, py: null,                              ocr: 'endif' },
  { id: 'endw',   ind: 1, py: null,                              ocr: 'endwhile' }
];
lines.inOrderIter = [
  ...stk,
  { id: 'cur',    ind: 1, py: 'current = {root}',                ocr: 'current = root' },
  { id: 'while',  ind: 1, py: 'while current is not None or not stack.is_empty():', ocr: 'while current != null or stack.isEmpty() == false' },
  { id: 'inner',  ind: 2, py: 'while current is not None:',      ocr: 'while current != null' },
  { id: 'push',   ind: 3, py: 'stack.push(current)',             ocr: 'stack.push(current)' },
  { id: 'gol',    ind: 3, py: 'current = current.left',          ocr: 'current = current.left' },
  { id: 'endin',  ind: 2, py: null,                              ocr: 'endwhile' },
  { id: 'pop',    ind: 2, py: 'current = stack.pop()',           ocr: 'current = stack.pop()' },
  { id: 'print',  ind: 2, py: 'print(current.data)',             ocr: 'print(current.data)' },
  { id: 'gor',    ind: 2, py: 'current = current.right',         ocr: 'current = current.right' },
  { id: 'endw',   ind: 1, py: null,                              ocr: 'endwhile' }
];
lines.postOrderIter = [
  ...stk,
  { id: 'cur',    ind: 1, py: 'current = {root}',                ocr: 'current = root' },
  { id: 'last',   ind: 1, py: 'last = None',                     ocr: 'last = null' },
  { id: 'while',  ind: 1, py: 'while current is not None or not stack.is_empty():', ocr: 'while current != null or stack.isEmpty() == false' },
  { id: 'ifc',    ind: 2, py: 'if current is not None:',         ocr: 'if current != null then' },
  { id: 'push',   ind: 3, py: 'stack.push(current)',             ocr: 'stack.push(current)' },
  { id: 'gol',    ind: 3, py: 'current = current.left',          ocr: 'current = current.left' },
  { id: 'else',   ind: 2, py: 'else:',                           ocr: 'else' },
  { id: 'peek',   ind: 3, py: 'top_node = stack.peek()',         ocr: 'topNode = stack.peek()' },
  { id: 'ifr',    ind: 3, py: 'if top_node.right is not None and top_node.right != last:', ocr: 'if topNode.right != null and topNode.right != last then' },
  { id: 'gor',    ind: 4, py: 'current = top_node.right',        ocr: 'current = topNode.right' },
  { id: 'elser',  ind: 3, py: 'else:',                           ocr: 'else' },
  { id: 'print',  ind: 4, py: 'print(top_node.data)',            ocr: 'print(topNode.data)' },
  { id: 'pop',    ind: 4, py: 'last = stack.pop()',              ocr: 'last = stack.pop()' },
  { id: 'endifr', ind: 3, py: null,                              ocr: 'endif' },
  { id: 'endifc', ind: 2, py: null,                              ocr: 'endif' },
  { id: 'endw',   ind: 1, py: null,                              ocr: 'endwhile' }
];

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
const start = (S) => {
  S.fresh = null; S.visited = []; S.output = [];
  // nodes that a delete unlinked are tidied away
  const live = new Set();
  const mark = (id) => { if (id !== null && id !== undefined && !live.has(id)) { live.add(id); mark(S.nodes[id].left); mark(S.nodes[id].right); } };
  mark(S.root);
  for (const id of Object.keys(S.nodes)) if (!live.has(Number(id))) delete S.nodes[id];
};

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
  const id = yield* call('new', 'nodeInit', (CL) => nodeInit(S, CL, v), [v]);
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
        yield { line: L1.place, msg: `The tree can only have ${LEVELS} levels, so this node cannot be placed.`, error: true, hl: cur };
        delete S.nodes[id]; S.fresh = null;       // the unplaced node is thrown away
        return { msg: `The tree can only have ${LEVELS} levels, so ${v} was not added.`, error: true };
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

function* del(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call delete(${v}). We want to remove ${v} from the tree.` };
  let parent = null;
  yield { line: 'par', msg: 'parent will follow one step behind current. It starts empty.' };
  L.parent = ref(S, parent);
  let cur = S.root;
  yield { line: 'cur', msg: 'Start at the root.', hl: cur };
  L.current = ref(S, cur);
  for (;;) {
    const found = cur !== null && same(v, S.nodes[cur].data);
    yield { line: 'find', msg: cur === null ? 'current is empty, so we have run off the bottom of the tree. Stop looking.' : found ? `current holds ${S.nodes[cur].data}, which is ${v}. Stop looking.` : `current holds ${S.nodes[cur].data}, not ${v}. Keep looking.`, hl: cur };
    if (cur === null || found) break;
    const n = S.nodes[cur];
    yield { line: 'step', msg: `parent moves to where current is: the node holding ${n.data}.`, hl: cur };
    parent = cur; L.parent = ref(S, parent);
    const left = less(v, n.data);
    yield { line: 'lt', msg: `Is ${v} less than ${n.data}? ${left ? 'Yes, so look on the left.' : 'No, so look on the right.'}`, hl: cur };
    yield { line: left ? 'gol' : 'gor', msg: `Move down to the ${left ? 'left' : 'right'}.`, hl: cur };
    cur = n[left ? 'left' : 'right']; L.current = ref(S, cur);
  }
  yield { line: 'miss', msg: cur === null ? `${v} was not found.` : `${v} was found.`, hl: cur };
  if (cur === null) {
    yield { line: 'retf', msg: `${v} is not in the tree, so there is nothing to delete. Return false.` };
    return { msg: `${v} is not in the tree, so nothing was deleted.`, ret: false };
  }
  const two = S.nodes[cur].left !== null && S.nodes[cur].right !== null;
  yield { line: 'two', msg: two ? `${v} has two children, so it cannot simply be removed. We swap in the next value up, the smallest in its right subtree.` : `${v} has at most one child, so it can be removed by linking its parent past it.`, hl: cur };
  if (two) {
    yield { line: 'spar', msg: 'parent becomes the node being deleted. It is the successor\'s parent until we move down.', hl: cur };
    parent = cur; L.parent = ref(S, parent);
    let succ = S.nodes[cur].right;
    yield { line: 'succ', msg: `Start the successor at the right child, ${S.nodes[succ].data}.`, hl: succ };
    L.successor = ref(S, succ);
    for (;;) {
      const more = S.nodes[succ].left !== null;
      yield { line: 'swhile', msg: more ? `${S.nodes[succ].data} has a left child, so there is a smaller value further down.` : `${S.nodes[succ].data} has no left child, so it is the smallest. Stop.`, hl: succ };
      if (!more) break;
      yield { line: 'spar2', msg: `parent follows the successor: it is now the node holding ${S.nodes[succ].data}.`, hl: succ };
      parent = succ; L.parent = ref(S, parent);
      yield { line: 'sgo', msg: `Move the successor down to its left child, ${S.nodes[S.nodes[succ].left].data}.`, hl: succ };
      succ = S.nodes[succ].left; L.successor = ref(S, succ);
    }
    yield { line: 'copy', msg: `Copy the successor's value, ${S.nodes[succ].data}, over ${v}. The node that held ${v} now holds ${S.nodes[succ].data}.`, hl: cur };
    S.nodes[cur].data = S.nodes[succ].data;
    yield { line: 'cur2', msg: `current becomes the successor, which is the node that must now be removed (it holds ${S.nodes[succ].data} twice).`, hl: succ };
    cur = succ; L.current = ref(S, cur);
  }
  const left = S.nodes[cur].left !== null;
  yield { line: 'chl', msg: left ? `current has a left child, ${S.nodes[S.nodes[cur].left].data}.` : 'current has no left child.', hl: cur };
  const child = left ? S.nodes[cur].left : S.nodes[cur].right;
  yield { line: left ? 'cl' : 'cr', msg: child === null ? `current has no children at all, so child is empty.` : `child is the node holding ${S.nodes[child].data}, the only child current has.`, hl: cur };
  L.child = ref(S, child);
  yield { line: 'isroot', msg: parent === null ? 'parent is empty, so current is the root.' : `parent is the node holding ${S.nodes[parent].data}.`, hl: cur };
  if (parent === null) {
    yield { line: 'setroot', msg: 'Make child the new root.', hl: cur };
    S.root = child;
  } else {
    const isLeft = S.nodes[parent].left === cur;
    yield { line: 'isleft', msg: isLeft ? 'current is the left child of parent.' : 'current is not the left child of parent, so it is the right child.', hl: parent };
    yield { line: isLeft ? 'setl' : 'setr', msg: `Link parent's ${isLeft ? 'left' : 'right'} to child, which takes current out of the tree.`, hl: parent };
    S.nodes[parent][isLeft ? 'left' : 'right'] = child;
  }
  yield { line: 'rett', msg: `The node is no longer linked in. Return true.` };
  return { msg: `Deleted ${v}.`, ret: true };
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

/* ---------- iterative traversals ---------- */
const showStack = (S, st) => `[${st.map((id) => ref(S, id)).join(', ')}]`;
const outputMsg = (key, S) => (S.output.length ? `${TITLES[key]}: ${S.output.join(', ')}` : 'The tree is empty, so there is nothing to output.');
const emit = (S, n) => { S.output.push(n.data); S.visited.push(n.id); };
const label = (S, id) => S.nodes[id].data;

function* preOrderIter(S, L) {
  start(S);
  const st = [];
  yield { line: 'def', msg: 'Call pre_order_iterative(). There is no recursion: a stack of nodes still to visit does that job.' };
  yield { line: 'stack', msg: 'Make an empty stack to hold the nodes still to visit.' };
  L.stack = showStack(S, st);
  const empty = S.root === null;
  yield { line: 'if', msg: empty ? 'The tree is empty, so there is nothing to push.' : `The tree has a root, ${label(S, S.root)}.`, hl: S.root };
  if (!empty) {
    yield { line: 'pushr0', msg: `Push the root, ${label(S, S.root)}, onto the stack.`, hl: S.root };
    st.push(S.root); L.stack = showStack(S, st);
  }
  for (;;) {
    yield { line: 'while', msg: st.length ? 'The stack is not empty, so there is still a node to visit.' : 'The stack is empty, so every node has been visited. The loop ends.' };
    if (!st.length) break;
    yield { line: 'pop', msg: `Pop the top of the stack: ${label(S, st[st.length - 1])}.`, hl: st[st.length - 1] };
    const id = st.pop(); L.node = ref(S, id); L.stack = showStack(S, st);
    const n = S.nodes[id];
    yield { line: 'print', msg: `Output ${n.data}.`, hl: id };
    emit(S, n);
    yield { line: 'ifr', msg: n.right === null ? `${n.data} has no right child.` : `${n.data} has a right child, ${label(S, n.right)}.`, hl: id };
    if (n.right !== null) {
      yield { line: 'pushr', msg: `Push ${label(S, n.right)}. It goes in first so that the left child is on top and comes out first.`, hl: n.right };
      st.push(n.right); L.stack = showStack(S, st);
    }
    yield { line: 'ifl', msg: n.left === null ? `${n.data} has no left child.` : `${n.data} has a left child, ${label(S, n.left)}.`, hl: id };
    if (n.left !== null) {
      yield { line: 'pushl', msg: `Push ${label(S, n.left)}.`, hl: n.left };
      st.push(n.left); L.stack = showStack(S, st);
    }
  }
  return { msg: outputMsg('preOrder', S) };
}

function* inOrderIter(S, L) {
  start(S);
  const st = [];
  yield { line: 'def', msg: 'Call in_order_iterative(). A stack of nodes we have passed on the way down replaces the recursion.' };
  yield { line: 'stack', msg: 'Make an empty stack to remember the nodes we pass on the way down.' };
  L.stack = showStack(S, st);
  let cur = S.root;
  yield { line: 'cur', msg: 'Start at the root.', hl: cur };
  L.current = ref(S, cur);
  for (;;) {
    yield { line: 'while', msg: cur !== null ? 'current is not empty, so there is a node to go down from.' : st.length ? 'current is empty but the stack is not, so there are nodes still waiting.' : 'current is empty and so is the stack, so every node has been visited. The loop ends.', hl: cur };
    if (cur === null && !st.length) break;
    for (;;) {
      yield { line: 'inner', msg: cur === null ? 'current is empty: there is nothing further left.' : 'current is not empty, so go as far left as possible.', hl: cur };
      if (cur === null) break;
      yield { line: 'push', msg: `Push ${label(S, cur)}. We will come back to it once its left side is done.`, hl: cur };
      st.push(cur); L.stack = showStack(S, st);
      yield { line: 'gol', msg: `Move to the left child${S.nodes[cur].left === null ? ', which is empty' : `, ${label(S, S.nodes[cur].left)}`}.`, hl: cur };
      cur = S.nodes[cur].left; L.current = ref(S, cur);
    }
    yield { line: 'pop', msg: `Pop the top of the stack: ${label(S, st[st.length - 1])}. Its left side is finished.`, hl: st[st.length - 1] };
    cur = st.pop(); L.current = ref(S, cur); L.stack = showStack(S, st);
    yield { line: 'print', msg: `Output ${label(S, cur)}.`, hl: cur };
    emit(S, S.nodes[cur]);
    yield { line: 'gor', msg: `Move to the right child${S.nodes[cur].right === null ? ', which is empty' : `, ${label(S, S.nodes[cur].right)}`}.`, hl: cur };
    cur = S.nodes[cur].right; L.current = ref(S, cur);
  }
  return { msg: outputMsg('inOrder', S) };
}

function* postOrderIter(S, L) {
  start(S);
  const st = [];
  yield { line: 'def', msg: 'Call post_order_iterative(). A stack replaces the recursion, and last remembers the node we just finished.' };
  yield { line: 'stack', msg: 'Make an empty stack.' };
  L.stack = showStack(S, st);
  let cur = S.root;
  yield { line: 'cur', msg: 'Start at the root.', hl: cur };
  L.current = ref(S, cur);
  let last = null;
  yield { line: 'last', msg: 'No node has been finished yet, so last is empty.' };
  L.last = ref(S, last);
  for (;;) {
    yield { line: 'while', msg: cur !== null ? 'current is not empty, so keep going.' : st.length ? 'current is empty but the stack is not, so there are nodes waiting.' : 'current is empty and so is the stack, so every node has been visited. The loop ends.', hl: cur };
    if (cur === null && !st.length) break;
    yield { line: 'ifc', msg: cur !== null ? 'current is not empty, so go down the left side first.' : 'current is empty, so look at the node on top of the stack.', hl: cur };
    if (cur !== null) {
      yield { line: 'push', msg: `Push ${label(S, cur)}.`, hl: cur };
      st.push(cur); L.stack = showStack(S, st);
      yield { line: 'gol', msg: `Move to the left child${S.nodes[cur].left === null ? ', which is empty' : `, ${label(S, S.nodes[cur].left)}`}.`, hl: cur };
      cur = S.nodes[cur].left; L.current = ref(S, cur);
    } else {
      yield { line: 'else', msg: 'Nothing further left.' };
      const top = st[st.length - 1];
      yield { line: 'peek', msg: `Look at the top of the stack without removing it: ${label(S, top)}.`, hl: top };
      L.top_node = ref(S, top);
      const n = S.nodes[top];
      const goRight = n.right !== null && n.right !== last;
      yield { line: 'ifr', msg: n.right === null ? `${n.data} has no right child, so there is nothing to do on the right.` : n.right === last ? `${n.data}'s right child, ${label(S, n.right)}, is the node we just finished, so the right side is done.` : `${n.data} has a right child, ${label(S, n.right)}, that has not been visited yet.`, hl: top };
      if (goRight) {
        yield { line: 'gor', msg: `Move to the right child, ${label(S, n.right)}.`, hl: top };
        cur = n.right; L.current = ref(S, cur);
      } else {
        yield { line: 'elser', msg: 'Both sides are finished, so this node can be output.', hl: top };
        yield { line: 'print', msg: `Output ${n.data}.`, hl: top };
        emit(S, n);
        yield { line: 'pop', msg: `Pop ${n.data} off the stack and remember it in last.`, hl: top };
        last = st.pop(); L.last = ref(S, last); L.stack = showStack(S, st);
      }
    }
  }
  return { msg: outputMsg('postOrder', S) };
}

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
    delete:    { ...OP_META.delete,    lines: lines.delete,    gen: del },
    preOrder:  { ...OP_META.preOrder,  lines: lines.preOrder,  gen: traversal('preOrder') },
    inOrder:   { ...OP_META.inOrder,   lines: lines.inOrder,   gen: traversal('inOrder') },
    postOrder: { ...OP_META.postOrder, lines: lines.postOrder, gen: traversal('postOrder') },
    preOrderIter:  { ...OP_META.preOrderIter,  lines: lines.preOrderIter,  gen: preOrderIter },
    inOrderIter:   { ...OP_META.inOrderIter,   lines: lines.inOrderIter,   gen: inOrderIter },
    postOrderIter: { ...OP_META.postOrderIter, lines: lines.postOrderIter, gen: postOrderIter },
    nodeInit:  { ...OP_META.nodeInit,  lines: lines.nodeInit,  gen: nodeInit }
  }
};

export const binaryTree = {
  id: 'bst',
  label: 'OOP (node objects)',
  title: 'Binary search tree',
  noun: 'tree',
  pointerKey: null,
  animates: true,
  noSize: true,
  bounded: false,
  clearLabel: 'Clear tree',
  valueOp: 'insert',
  /** The values in the tree (Search and Delete with an empty box pick one of these). */
  values: (S) => {
    const out = [];
    const walk = (id) => { if (id === null || !S.nodes[id]) return; out.push(S.nodes[id].data); walk(S.nodes[id].left); walk(S.nodes[id].right); };
    walk(S.root);
    return out;
  },
  opOrder: OP_ORDER,
  opMeta: OP_META,
  conventions: { default: convention },
  convention: () => convention,
  createView: (stage) => new TreeView(stage, { objects: true }),
  vars: (S) => [['root', ref(S, S.root)]],
  /** A traversal is started with the root, which reads as a node (or None). */
  argText: (S, key, a, lang) => (OP_META[key].rootArg ? (a === null ? (lang === 'py' ? 'None' : 'null') : ref(S, a)) : String(a)),
  maxDepth: MAX_DEPTH
};
export { MAX_DEPTH, less, same, ORDERS };
