/* Linked stack: nodes with a data cell and a next link, and a head pointer to the top node.
   Push builds a node, points its next at the old head, then moves head. Pop moves head on to the
   next node; the old top node is left unlinked (it is drawn faded until the next push or pop).

   There is no maximum size, so no isFull(). Errors are raised as exceptions, as for the array
   stack. State: { head: id|null, nextId, nodes: { id: { id, data, next: id|null } }, fresh: id|null }. */

import { RAISE } from './stack-shared.js';
import { call } from './call.js';
import { LinkedStackView } from '../linked-stack-view.js';

const OP_ORDER = ['push', 'pop', 'peek', 'isEmpty'];   // nodeInit is only ever called by push, so it has no button
const OP_META = {
  push:    { label: 'Push',      name: { py: 'push',     ocr: 'push' },    kind: 'procedure', params: ['value'], locals: ['new_node'], assigns: ['head'] },
  pop:     { label: 'Pop',       name: { py: 'pop',      ocr: 'pop' },     kind: 'function',  params: [],        locals: ['value'],    assigns: ['head'] },
  peek:    { label: 'Peek',      name: { py: 'peek',     ocr: 'peek' },    kind: 'function',  params: [],        assigns: [] },
  isEmpty: { label: 'Is empty?', name: { py: 'is_empty', ocr: 'isEmpty' }, kind: 'function',  params: [],        assigns: [] },
  // the Node constructor, called by push: __init__ in Python, new in ERL (whose parameter is pData)
  nodeInit: { label: 'Node', name: { py: '__init__', ocr: 'new' }, kind: 'procedure', ctor: true, params: ['data'], ocrParams: ['pData'], assigns: [] }
};

const lines = {
  push: [
    { id: 'new',     ind: 1, py: 'new_node = Node(value)',        ocr: 'newNode = new Node(value)' },
    { id: 'link',    ind: 1, py: 'new_node.next = {head}',        ocr: 'newNode.next = head' },
    { id: 'sethead', ind: 1, py: '{head} = new_node',             ocr: 'head = newNode' }
  ],
  pop: [
    { id: 'if',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
    { id: 'raise', ind: 2, ...RAISE('Stack underflow') },
    { id: 'endif', ind: 1, py: null,                ocr: 'endif' },
    { id: 'read',  ind: 1, py: 'value = {head}.data', ocr: 'value = head.data' },
    { id: 'move',  ind: 1, py: '{head} = {head}.next', ocr: 'head = head.next' },
    { id: 'ret',   ind: 1, py: 'return value',       ocr: 'return value' }
  ],
  peek: [
    { id: 'if',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
    { id: 'raise', ind: 2, ...RAISE('Stack is empty') },
    { id: 'endif', ind: 1, py: null,                ocr: 'endif' },
    { id: 'ret',   ind: 1, py: 'return {head}.data', ocr: 'return head.data' }
  ],
  isEmpty: [
    { id: 'ret',   ind: 1, py: 'return {head} == None', ocr: 'return head == null' }
  ],
  nodeInit: [
    { id: 'data',  ind: 1, py: 'self.data = data',  ocr: 'data = pData' },
    { id: 'next',  ind: 1, py: 'self.next = None',  ocr: 'next = null' }
  ]
};

/** How a reference to a node reads in the watch window. */
const ref = (S, id) => (id === null ? null : `Node(${S.nodes[id].data})`);

/** Nodes left over from an earlier pop (no longer linked) are tidied away when the next operation starts. */
function prune(S) {
  const live = new Set();
  for (let id = S.head; id !== null; id = S.nodes[id].next) live.add(id);
  for (const id of Object.keys(S.nodes)) if (!live.has(Number(id))) delete S.nodes[id];
  S.fresh = null;
}

/** The Node constructor. The empty node exists as soon as it is called; __init__ then fills it in. Returns the node's id. */
function* nodeInit(S, L, v) {
  yield { line: 'def', msg: `Node(${v}) makes a new, empty node and runs its constructor, passing in ${v}.` };
  const id = S.nextId++;
  S.nodes[id] = { id };
  S.fresh = id;
  yield { line: 'data', msg: `Store ${v} in the node's data.`, hl: id };
  S.nodes[id].data = v;
  yield { line: 'next', msg: 'Set the node\'s next link to empty, because it does not link to another node yet.', hl: id };
  S.nodes[id].next = null;
  return { msg: '', ret: id };
}

function* push(S, L, v) {
  prune(S);
  yield { line: 'def', msg: `Call push(${v}). We want to put ${v} on top of the stack.` };
  yield { line: 'new', msg: `Create a new node holding ${v}, by calling the Node constructor.` };
  const id = yield* call('new', 'nodeInit', nodeInit(S, L, v), [v]);
  L.new_node = ref(S, id);
  yield { line: 'new', msg: `The constructor has finished, so new_node now refers to the new node holding ${v}.`, hl: id };
  yield { line: 'link', msg: S.head === null
    ? 'The stack is empty, so head is empty. Copy that into the new node\'s next link.'
    : `Point the new node's next link at the node head points to, the node holding ${S.nodes[S.head].data}.`, hl: id };
  S.nodes[id].next = S.head;
  yield { line: 'sethead', msg: 'Point head at the new node. It is now the top of the stack.', hl: id };
  S.head = id;
  S.fresh = null;
  return { msg: `Pushed ${v}.` };
}

function* pop(S, L) {
  prune(S);
  yield { line: 'def', msg: 'Call pop(). We want to remove the top item and give it back.' };
  yield { line: 'if', msg: 'First ask whether the stack is empty, by calling isEmpty().' };
  const empty = yield* call('if', 'isEmpty', isEmpty(S));
  yield { line: 'if', msg: `isEmpty() gave back ${empty ? 'true' : 'false'}, so the stack is ${empty ? 'empty' : 'not empty'}.` };
  if (empty) {
    yield { line: 'raise', msg: 'There is nothing to remove. An exception is raised and pop stops here, so nothing is returned.', error: true };
    return { msg: 'Exception: Stack underflow', error: true };
  }
  const top = S.nodes[S.head];
  yield { line: 'read', msg: `Copy the data from the node head points to, which is ${top.data}, into value.`, hl: top.id };
  L.value = top.data;
  yield { line: 'move', msg: `Point head at the next node. The old top node, holding ${top.data}, is no longer linked to head, so it is no longer part of the stack.`, hl: top.id };
  S.head = top.next;
  yield { line: 'ret', msg: `Return ${top.data}.` };
  return { msg: `Popped ${top.data}.`, ret: top.data };
}

function* peek(S) {
  yield { line: 'def', msg: 'Call peek(). We want to look at the top item without removing it.' };
  yield { line: 'if', msg: 'First ask whether the stack is empty, by calling isEmpty().' };
  const empty = yield* call('if', 'isEmpty', isEmpty(S));
  yield { line: 'if', msg: `isEmpty() gave back ${empty ? 'true' : 'false'}, so the stack is ${empty ? 'empty' : 'not empty'}.` };
  if (empty) {
    yield { line: 'raise', msg: 'There is nothing to look at. An exception is raised and peek stops here, so nothing is returned.', error: true };
    return { msg: 'Exception: Stack is empty', error: true };
  }
  const top = S.nodes[S.head];
  yield { line: 'ret', msg: `Return the data in the node head points to, which is ${top.data}. head does not move, so the stack is unchanged.`, hl: top.id };
  return { msg: `The top item is ${top.data}. The stack is unchanged.`, ret: top.data };
}

function* isEmpty(S) {
  yield { line: 'def', msg: 'Call isEmpty(). It reports whether there is anything on the stack.' };
  const r = S.head === null;
  yield { line: 'ret', msg: `Is head empty? ${r ? 'Yes' : 'No'}, so the answer is ${r ? 'true' : 'false'}.` };
  return { msg: r ? 'The stack is empty.' : 'The stack is not empty.', ret: r };
}

function setup(lang, style) {
  if (lang === 'py') {
    const node = [
      { ind: 0, text: 'class Node:' },
      { ind: 1, text: 'def __init__(self, data):' },
      { ind: 2, text: 'self.data = data' },
      { ind: 2, text: 'self.next = None' }
    ];
    return style === 'oop'
      ? [...node,
        { ind: 0, text: 'class Stack:' },
        { ind: 1, text: 'def __init__(self):' },
        { ind: 2, text: 'self.head = None' },
        { ind: 0, text: 'my_stack = Stack()' }]
      : [...node, { ind: 0, text: 'head = None' }];
  }
  const node = [
    { ind: 0, text: 'class Node' },
    { ind: 1, text: 'public data' },
    { ind: 1, text: 'public next' },
    { ind: 1, text: 'public procedure new(pData)' },
    { ind: 2, text: 'data = pData' },
    { ind: 2, text: 'next = null' },
    { ind: 1, text: 'endprocedure' },
    { ind: 0, text: 'endclass' }
  ];
  return style === 'oop'
    ? [...node,
      { ind: 0, text: 'class Stack' },
      { ind: 1, text: 'private head' },
      { ind: 1, text: 'public procedure new()' },
      { ind: 2, text: 'head = null' },
      { ind: 1, text: 'endprocedure' },
      { ind: 0, text: 'endclass' },
      { ind: 0, text: 'myStack = new Stack()' }]
    : [...node, { ind: 0, text: 'global head = null' }];
}

const convention = {
  id: 'default',
  init(size) { return { size, head: null, nextId: 1, nodes: {}, fresh: null }; },
  setup,
  ops: {
    push:    { ...OP_META.push,    lines: lines.push,    gen: push },
    pop:     { ...OP_META.pop,     lines: lines.pop,     gen: pop },
    peek:    { ...OP_META.peek,    lines: lines.peek,    gen: peek },
    isEmpty: { ...OP_META.isEmpty, lines: lines.isEmpty, gen: isEmpty },
    nodeInit: { ...OP_META.nodeInit, lines: lines.nodeInit, gen: nodeInit }
  }
};

export const linkedStack = {
  id: 'linked',
  label: 'Linked list',
  title: 'Linked stack',
  noun: 'stack',
  pointerKey: null,                  // no pointer convention to choose
  animates: true,                    // its view can animate changes (the Animate setting)
  noSize: true,                      // no maximum size
  bounded: false,                    // so no isFull()
  clearLabel: 'Clear stack',
  valueOp: 'push',
  opOrder: OP_ORDER,
  opMeta: OP_META,
  conventions: { default: convention },
  convention: () => convention,
  createView: (stage) => new LinkedStackView(stage),
  vars: (S) => [['head', ref(S, S.head)]]
};
