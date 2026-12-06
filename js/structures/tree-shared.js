/* What the three binary search tree implementations (node objects, array, adjacency matrix) have in common:
   comparing values, the operation list and metadata, the traversal listings, the recursive traversal itself,
   messages, the Stack class the iterative traversals use, the Queue class the breadth-first traversal uses, and the descriptor fields they all share.

   Each implementation describes where a traversal is with a "place" (a node id, an index or a node number) and
   gives walk() an adapter that knows how to read its own storage (see walk below). */

import { call } from './call.js';

/* ---------- comparing values ---------- */
/** Numbers compare as numbers, anything else as text. */
const num = (v) => (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : v);
export const less = (a, b) => { const x = num(a), y = num(b); return typeof x === typeof y ? x < y : String(x) < String(y); };
export const same = (a, b) => num(a) === num(b);

/* ---------- operations ---------- */
export const OP_ORDER = ['insert', 'search', 'delete', 'preOrder', 'inOrder', 'postOrder', 'preOrderIter', 'inOrderIter', 'postOrderIter', 'breadthFirst'];

/** Metadata for the seven traversals (breadth-first has only one version, with a queue, so it is offered either way). `param` is what a recursive call is given (node or index); `locals` the iterative versions' variables. */
export function traversalMeta(param, locals) {
  const trav = (label, py, ocr) => ({ label, name: { py, ocr }, kind: 'procedure', params: [param], rootArg: true, recursive: true, assigns: [] });
  const iter = (key, label, py, ocr) => ({ label, iterative: true, name: { py, ocr }, kind: 'procedure', params: [], locals: locals[key], assigns: [] });
  return {
    preOrder:  trav('Pre-order', 'pre_order', 'preOrder'),
    inOrder:   trav('In-order', 'in_order', 'inOrder'),
    postOrder: trav('Post-order', 'post_order', 'postOrder'),
    // the same traversals with a loop and a stack instead of recursion
    preOrderIter:  iter('pre', 'Pre-order', 'pre_order_iterative', 'preOrderIterative'),
    inOrderIter:   iter('in', 'In-order', 'in_order_iterative', 'inOrderIterative'),
    postOrderIter: iter('post', 'Post-order', 'post_order_iterative', 'postOrderIterative'),
    breadthFirst: { label: 'Breadth-first', name: { py: 'breadth_first', ocr: 'breadthFirst' }, kind: 'procedure', params: [], locals: locals.bfs, assigns: [] }
  };
}

/** The operations of a convention: each op's metadata with its listing and generator. */
export const makeOps = (meta, lines, gens) => Object.fromEntries(Object.keys(gens).map((k) => [k, { ...meta[k], lines: lines[k], gen: gens[k] }]));

/* ---------- recursive traversals ---------- */
export const ORDERS = { preOrder: ['print', 'left', 'right'], inOrder: ['left', 'print', 'right'], postOrder: ['left', 'right', 'print'] };
const TITLES = { preOrder: 'Pre-order', inOrder: 'In-order', postOrder: 'Post-order', breadthFirst: 'Breadth-first' };

/** The listings of the three recursive traversals, which differ only in the order of their steps.
    `code` gives { py, ocr } for the test, the print, and the argument passed to the left and right calls. */
export function walkListings(code) {
  const make = (fn, ocrFn, order) => {
    const step = {
      print: { id: 'print', ind: 2, ...code.print },
      left:  { id: 'left',  ind: 2, py: `{${fn}}(${code.left.py})`,  ocr: `${ocrFn}(${code.left.ocr})` },
      right: { id: 'right', ind: 2, py: `{${fn}}(${code.right.py})`, ocr: `${ocrFn}(${code.right.ocr})` }
    };
    return [
      { id: 'if', ind: 1, py: `if ${code.test.py}:`, ocr: `if ${code.test.ocr} then` },
      ...order.map((k) => step[k]),
      { id: 'end', ind: 1, py: null, ocr: 'endif' }
    ];
  };
  return {
    preOrder: make('pre_order', 'preOrder', ORDERS.preOrder),
    inOrder: make('in_order', 'inOrder', ORDERS.inOrder),
    postOrder: make('post_order', 'postOrder', ORDERS.postOrder)
  };
}

/** The message at the end of a traversal. The values themselves are in the Output area, so it does not repeat them. */
export const outputMsg = (key, S) => (S.output.length ? `${TITLES[key]} traversal finished.` : 'The tree is empty, so there is nothing to output.');

/* One call of a recursive traversal at place `p`. The adapter `A` reads the implementation's storage:
     A.arg(S, p)         p as the code sees it, for the watch window and call stack ("Node(50)", 3, or null)
     A.hl(S, p)          what to highlight for p (undefined for nothing)
     A.empty(S, p)       true when there is no node at p
     A.ifMsg(S, p)       the message for the `if` line
     A.value(S, p)       the value at p
     A.visit(S, p)       record p as output
     A.child(S, p, part, key) a generator that yields any steps it needs on the `left` / `right` line
                         (the matrix asks child()) and returns the child's place
     A.callMsg(S, c, part, name)  the message just before the recursive call on child place c
     A.start(S)          tidies the state at the start of an operation; A.param names the parameter (node or index) */
function* walk(A, key, S, p) {
  const name = key.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());          // pre_order
  const a = A.arg(S, p);
  yield { line: 'def', msg: `Call ${name}(${a === null ? 'None' : a}).` };
  yield { line: 'if', msg: A.ifMsg(S, p), hl: A.hl(S, p) };
  if (A.empty(S, p)) return { msg: '' };
  for (const part of ORDERS[key]) {
    if (part === 'print') {
      yield { line: 'print', msg: `Output ${A.value(S, p)}.`, hl: A.hl(S, p) };
      A.visit(S, p);
    } else {
      const c = yield* A.child(S, p, part, key);
      yield { line: part, msg: A.callMsg(S, c, part, name), hl: A.hl(S, p) };
      yield* call(part, key, walk(A, key, S, c), [A.arg(S, c)]);
    }
  }
  return { msg: '' };
}

/** The generator of a recursive traversal: the main program calls it with the root's place. */
export const traversal = (A, key) => function* (S, L, p) {
  A.start(S);
  L[A.param] = A.arg(S, p);
  yield* walk(A, key, S, p);
  return { msg: outputMsg(key, S) };
};

/** The generators of the three recursive traversals. */
export const traversals = (A) => ({ preOrder: traversal(A, 'preOrder'), inOrder: traversal(A, 'inOrder'), postOrder: traversal(A, 'postOrder') });

/* ---------- iterative traversals ---------- */
export const STACK_LINE = { id: 'stack', ind: 1, py: 'stack = Stack()', ocr: 'stack = new Stack()' };

/** The Stack class the iterative traversals use, for the setup listing. `n` is the most it ever has to hold. */
export function stackClass(lang, n) {
  if (lang === 'py') {
    return [
      { ind: 0, text: 'class Stack:' },
      { ind: 1, text: 'def __init__(self):' },
      { ind: 2, text: 'self.items = []' },
      { ind: 1, text: 'def push(self, item):' },
      { ind: 2, text: 'self.items.append(item)' },
      { ind: 1, text: 'def pop(self):' },
      { ind: 2, text: 'return self.items.pop()' },
      { ind: 1, text: 'def peek(self):' },
      { ind: 2, text: 'return self.items[-1]' },
      { ind: 1, text: 'def is_empty(self):' },
      { ind: 2, text: 'return len(self.items) == 0' }
    ];
  }
  return [
    { ind: 0, text: 'class Stack' },
    { ind: 1, text: `private array items[${n}]` },
    { ind: 1, text: 'private top' },
    { ind: 1, text: 'public procedure new()' },
    { ind: 2, text: 'top = -1' },
    { ind: 1, text: 'endprocedure' },
    { ind: 1, text: 'public procedure push(item)' },
    { ind: 2, text: 'top = top + 1' },
    { ind: 2, text: 'items[top] = item' },
    { ind: 1, text: 'endprocedure' },
    { ind: 1, text: 'public function pop()' },
    { ind: 2, text: 'top = top - 1' },
    { ind: 2, text: 'return items[top + 1]' },
    { ind: 1, text: 'endfunction' },
    { ind: 1, text: 'public function peek()' },
    { ind: 2, text: 'return items[top]' },
    { ind: 1, text: 'endfunction' },
    { ind: 1, text: 'public function isEmpty()' },
    { ind: 2, text: 'return top == -1' },
    { ind: 1, text: 'endfunction' },
    { ind: 0, text: 'endclass' }
  ];
}

/* ---------- breadth-first traversal ---------- */
export const QUEUE_LINE = { id: 'queue', ind: 1, py: 'queue = Queue()', ocr: 'queue = new Queue()' };

/** The Queue class the breadth-first traversal uses, for the setup listing. `n` is the most it ever has to hold.
    In ERL a linear queue is enough: each node is enqueued once, so rear never passes n - 1. */
export function queueClass(lang, n) {
  if (lang === 'py') {
    return [
      { ind: 0, text: 'class Queue:' },
      { ind: 1, text: 'def __init__(self):' },
      { ind: 2, text: 'self.items = []' },
      { ind: 1, text: 'def enqueue(self, item):' },
      { ind: 2, text: 'self.items.append(item)' },
      { ind: 1, text: 'def dequeue(self):' },
      { ind: 2, text: 'return self.items.pop(0)' },
      { ind: 1, text: 'def is_empty(self):' },
      { ind: 2, text: 'return len(self.items) == 0' }
    ];
  }
  return [
    { ind: 0, text: 'class Queue' },
    { ind: 1, text: `private array items[${n}]` },
    { ind: 1, text: 'private front' },
    { ind: 1, text: 'private rear' },
    { ind: 1, text: 'public procedure new()' },
    { ind: 2, text: 'front = 0' },
    { ind: 2, text: 'rear = -1' },
    { ind: 1, text: 'endprocedure' },
    { ind: 1, text: 'public procedure enqueue(item)' },
    { ind: 2, text: 'rear = rear + 1' },
    { ind: 2, text: 'items[rear] = item' },
    { ind: 1, text: 'endprocedure' },
    { ind: 1, text: 'public function dequeue()' },
    { ind: 2, text: 'front = front + 1' },
    { ind: 2, text: 'return items[front - 1]' },
    { ind: 1, text: 'endfunction' },
    { ind: 1, text: 'public function isEmpty()' },
    { ind: 2, text: 'return front > rear' },
    { ind: 1, text: 'endfunction' },
    { ind: 0, text: 'endclass' }
  ];
}

/** A setup listing with the classes the traversals use in front of it: the Stack class when the iterative
    traversals are the ones offered, and always the Queue class (breadth-first is offered either way). */
export const withStack = (setup, n) => (lang, style, size, opts = {}) =>
  [...(opts.trav === 'iter' ? stackClass(lang, n) : []), ...queueClass(lang, n), ...setup(lang, style)];

/* ---------- descriptor ---------- */
/** The descriptor fields every tree implementation shares. A traversal is called with the root: `A.root(S)` is
    its place, and `rootArg.arg` shows a place as the code sees it (for the call stack). */
export const treeDescriptor = (meta, A) => ({
  rootArg: { start: A.root, arg: A.arg },
  noun: 'tree',
  pointerKey: null,
  animates: true,
  noSize: true,
  bounded: false,
  clearLabel: 'Clear tree',
  valueOp: 'insert',
  opOrder: OP_ORDER,
  opMeta: meta
});
