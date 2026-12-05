/* Linked queue: nodes with a data cell and a next link, a head pointer to the front node (where
   items leave) and a tail pointer to the last node (where items join).

   Enqueue builds a node, then either makes it the head (an empty queue) or links it after the
   current tail, and moves tail on to it. Dequeue moves head on to the next node and, if that left
   the queue empty, clears tail too, so that tail never points at a node that has left.

   There is no maximum size, so no isFull(). State: see linked-shared.js, plus tail. */

import { RAISE } from './stack-shared.js';
import { call } from './call.js';
import { ref, prune, nodeInit, NODE_INIT_META, NODE_INIT_LINES, NODE_INIT_OP, nodeClass } from './linked-shared.js';
import { LinkedView } from '../linked-view.js';

const OP_ORDER = ['enqueue', 'dequeue', 'peek', 'isEmpty'];   // nodeInit is only ever called by enqueue
const OP_META = {
  enqueue: { label: 'Enqueue',   name: { py: 'enqueue',  ocr: 'enqueue' },  kind: 'procedure', params: ['value'], locals: ['new_node'], assigns: ['head', 'tail'] },
  dequeue: { label: 'Dequeue',   name: { py: 'dequeue',  ocr: 'dequeue' },  kind: 'function',  params: [],        locals: ['value'],    assigns: ['head', 'tail'] },
  peek:    { label: 'Peek',      name: { py: 'peek',     ocr: 'peek' },     kind: 'function',  params: [],        assigns: [] },
  isEmpty: { label: 'Is empty?', name: { py: 'is_empty', ocr: 'isEmpty' },  kind: 'function',  params: [],        assigns: [] },
  nodeInit: NODE_INIT_META
};

const lines = {
  enqueue: [
    { id: 'new',     ind: 1, py: 'new_node = Node(value)',   ocr: 'newNode = new Node(value)' },
    { id: 'if',      ind: 1, py: 'if {is_empty}():',         ocr: 'if isEmpty() then' },
    { id: 'sethead', ind: 2, py: '{head} = new_node',        ocr: 'head = newNode' },
    { id: 'else',    ind: 1, py: 'else:',                    ocr: 'else' },
    { id: 'link',    ind: 2, py: '{tail}.next = new_node',   ocr: 'tail.next = newNode' },
    { id: 'endif',   ind: 1, py: null,                       ocr: 'endif' },
    { id: 'settail', ind: 1, py: '{tail} = new_node',        ocr: 'tail = newNode' }
  ],
  dequeue: [
    { id: 'if',      ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
    { id: 'raise',   ind: 2, ...RAISE('Queue underflow') },
    { id: 'endif',   ind: 1, py: null,               ocr: 'endif' },
    { id: 'read',    ind: 1, py: 'value = {head}.data',  ocr: 'value = head.data' },
    { id: 'move',    ind: 1, py: '{head} = {head}.next', ocr: 'head = head.next' },
    { id: 'if2',     ind: 1, py: 'if {head} == None:',   ocr: 'if head == null then' },
    { id: 'cleartail', ind: 2, py: '{tail} = None',      ocr: 'tail = null' },
    { id: 'endif2',  ind: 1, py: null,                   ocr: 'endif' },
    { id: 'ret',     ind: 1, py: 'return value',        ocr: 'return value' }
  ],
  peek: [
    { id: 'if',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
    { id: 'raise', ind: 2, ...RAISE('Queue is empty') },
    { id: 'endif', ind: 1, py: null,               ocr: 'endif' },
    { id: 'ret',   ind: 1, py: 'return {head}.data', ocr: 'return head.data' }
  ],
  isEmpty: [
    { id: 'ret',   ind: 1, py: 'return {head} == None', ocr: 'return head == null' }
  ],
  nodeInit: NODE_INIT_LINES
};

function* enqueue(S, L, v) {
  prune(S);
  yield { line: 'def', msg: `Call enqueue(${v}). We want to add ${v} at the back of the queue.` };
  yield { line: 'new', msg: `Create a new node holding ${v}, by calling the Node constructor.` };
  const id = yield* call('new', 'nodeInit', (CL) => nodeInit(S, CL, v), [v]);
  L.new_node = ref(S, id);
  yield { line: 'new', msg: `The constructor has finished, so new_node now refers to the new node holding ${v}.`, hl: id };
  yield { line: 'if', msg: 'Ask whether the queue is empty, by calling isEmpty().' };
  const empty = yield* call('if', 'isEmpty', isEmpty(S));
  yield { line: 'if', msg: `isEmpty() gave back ${empty ? 'true' : 'false'}, so the queue is ${empty ? 'empty' : 'not empty'}.` };
  if (empty) {
    yield { line: 'sethead', msg: 'The queue was empty, so the new node is also the front. Point head at it.', hl: id };
    S.head = id;
  } else {
    yield { line: 'link', msg: `Link the node at the back, the one holding ${S.nodes[S.tail].data}, to the new node by setting its next link.`, hl: S.tail };
    S.nodes[S.tail].next = id;
  }
  yield { line: 'settail', msg: 'Point tail at the new node. It is now the back of the queue.', hl: id };
  S.tail = id;
  S.fresh = null;
  return { msg: `Enqueued ${v}.` };
}

function* dequeue(S, L) {
  prune(S);
  yield { line: 'def', msg: 'Call dequeue(). We want to remove the item at the front and give it back.' };
  yield { line: 'if', msg: 'First ask whether the queue is empty, by calling isEmpty().' };
  const empty = yield* call('if', 'isEmpty', isEmpty(S));
  yield { line: 'if', msg: `isEmpty() gave back ${empty ? 'true' : 'false'}, so the queue is ${empty ? 'empty' : 'not empty'}.` };
  if (empty) {
    yield { line: 'raise', msg: 'There is nothing to remove. An exception is raised and dequeue stops here, so nothing is returned.', error: true };
    return { msg: 'Exception: Queue underflow', error: true };
  }
  const front = S.nodes[S.head];
  yield { line: 'read', msg: `Copy the data from the node head points to, which is ${front.data}, into value.`, hl: front.id };
  L.value = front.data;
  yield { line: 'move', msg: `Point head at the next node. The old front node, holding ${front.data}, is no longer linked to head, so it has left the queue.`, hl: front.id };
  S.head = front.next;
  yield { line: 'if2', msg: S.head === null ? 'head is now empty, so that was the only item.' : 'head still points at a node, so the queue is not empty.' };
  if (S.head === null) {
    yield { line: 'cleartail', msg: 'The queue is empty, so tail must be emptied too. Otherwise it would still point at the node that left.', hl: front.id };
    S.tail = null;
  }
  yield { line: 'ret', msg: `Return ${front.data}.` };
  return { msg: `Dequeued ${front.data}.`, ret: front.data };
}

function* peek(S) {
  yield { line: 'def', msg: 'Call peek(). We want to look at the front item without removing it.' };
  yield { line: 'if', msg: 'First ask whether the queue is empty, by calling isEmpty().' };
  const empty = yield* call('if', 'isEmpty', isEmpty(S));
  yield { line: 'if', msg: `isEmpty() gave back ${empty ? 'true' : 'false'}, so the queue is ${empty ? 'empty' : 'not empty'}.` };
  if (empty) {
    yield { line: 'raise', msg: 'There is nothing to look at. An exception is raised and peek stops here, so nothing is returned.', error: true };
    return { msg: 'Exception: Queue is empty', error: true };
  }
  const front = S.nodes[S.head];
  yield { line: 'ret', msg: `Return the data in the node head points to, which is ${front.data}. Nothing moves, so the queue is unchanged.`, hl: front.id };
  return { msg: `The front item is ${front.data}. The queue is unchanged.`, ret: front.data };
}

function* isEmpty(S) {
  yield { line: 'def', msg: 'Call isEmpty(). It reports whether there is anything in the queue.' };
  const r = S.head === null;
  yield { line: 'ret', msg: `Is head empty? ${r ? 'Yes' : 'No'}, so the answer is ${r ? 'true' : 'false'}.` };
  return { msg: r ? 'The queue is empty.' : 'The queue is not empty.', ret: r };
}

function setup(lang, style) {
  const node = nodeClass(lang);
  if (lang === 'py') {
    return style === 'oop'
      ? [...node,
        { ind: 0, text: 'class Queue:' },
        { ind: 1, text: 'def __init__(self):' },
        { ind: 2, text: 'self.head = None' },
        { ind: 2, text: 'self.tail = None' },
        { ind: 0, text: 'my_queue = Queue()' }]
      : [...node, { ind: 0, text: 'head = None' }, { ind: 0, text: 'tail = None' }];
  }
  return style === 'oop'
    ? [...node,
      { ind: 0, text: 'class Queue' },
      { ind: 1, text: 'private head' },
      { ind: 1, text: 'private tail' },
      { ind: 1, text: 'public procedure new()' },
      { ind: 2, text: 'head = null' },
      { ind: 2, text: 'tail = null' },
      { ind: 1, text: 'endprocedure' },
      { ind: 0, text: 'endclass' },
      { ind: 0, text: 'myQueue = new Queue()' }]
    : [...node, { ind: 0, text: 'global head = null' }, { ind: 0, text: 'global tail = null' }];
}

const convention = {
  id: 'default',
  init(size) { return { size, head: null, tail: null, nextId: 1, nodes: {}, fresh: null }; },
  setup,
  ops: {
    enqueue: { ...OP_META.enqueue, lines: lines.enqueue, gen: enqueue },
    dequeue: { ...OP_META.dequeue, lines: lines.dequeue, gen: dequeue },
    peek:    { ...OP_META.peek,    lines: lines.peek,    gen: peek },
    isEmpty: { ...OP_META.isEmpty, lines: lines.isEmpty, gen: isEmpty },
    nodeInit: NODE_INIT_OP
  }
};

export const linkedQueue = {
  id: 'linked',
  label: 'Linked list',
  title: 'Linked queue',
  noun: 'queue',
  pointerKey: null,
  animates: true,
  noSize: true,
  bounded: false,
  clearLabel: 'Clear queue',
  valueOp: 'enqueue',
  opOrder: OP_ORDER,
  opMeta: OP_META,
  conventions: { default: convention },
  convention: () => convention,
  createView: (stage) => new LinkedView(stage, { tail: true }),
  vars: (S) => [['head', ref(S, S.head)], ['tail', ref(S, S.tail)]]
};
