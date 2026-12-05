/* Linked list (A Level): nodes with a data cell and a next link, and a head pointer to the first node.
   The list is kept in order, so insert walks along to the right place and links the new node in between;
   delete walks along with current one node behind the node it is looking at, and links current past it.
   Search and traverse follow the links from head to the end.

   State: see linked-shared.js, plus `output` (what traverse has printed) and `place`, a drawing aid: where a node
   that is not in the list (being inserted, or just deleted) is drawn on the second row, as a position along the
   list (2.5 is under the gap after the third node). Nothing in the code reads it. */

import { call } from './call.js';
import { ref, nodeInit, NODE_INIT_META, NODE_INIT_LINES, NODE_INIT_OP, nodeClass } from './linked-shared.js';
import { less, same } from './tree-shared.js';
import { LinkedView } from '../linked-view.js';

const OP_ORDER = ['insert', 'delete', 'search', 'traverse'];   // nodeInit is only ever called by insert
const OP_META = {
  insert:   { label: 'Insert',   name: { py: 'insert',   ocr: 'insert' },   kind: 'procedure', params: ['value'], locals: ['new_node', 'current'], assigns: ['head'] },
  delete:   { label: 'Delete',   name: { py: 'delete',   ocr: 'delete' },   kind: 'function',  params: ['value'], locals: ['current'], assigns: ['head'] },
  search:   { label: 'Search',   name: { py: 'search',   ocr: 'search' },   kind: 'function',  params: ['value'], locals: ['current'], assigns: [] },
  traverse: { label: 'Traverse', name: { py: 'traverse', ocr: 'traverse' }, kind: 'procedure', params: [],        locals: ['current'], assigns: [] },
  nodeInit: NODE_INIT_META
};

const lines = {
  insert: [
    { id: 'new',     ind: 1, py: 'new_node = Node(value)',                                    ocr: 'newNode = new Node(value)' },
    { id: 'if',      ind: 1, py: 'if {head} is None or value < {head}.data:',                 ocr: 'if head == null or value < head.data then' },
    { id: 'linkh',   ind: 2, py: 'new_node.next = {head}',                                    ocr: 'newNode.next = head' },
    { id: 'sethead', ind: 2, py: '{head} = new_node',                                         ocr: 'head = newNode' },
    { id: 'else',    ind: 1, py: 'else:',                                                     ocr: 'else' },
    { id: 'cur',     ind: 2, py: 'current = {head}',                                          ocr: 'current = head' },
    { id: 'while',   ind: 2, py: 'while current.next is not None and current.next.data < value:', ocr: 'while current.next != null and current.next.data < value' },
    { id: 'move',    ind: 3, py: 'current = current.next',                                    ocr: 'current = current.next' },
    { id: 'endw',    ind: 2, py: null,                                                        ocr: 'endwhile' },
    { id: 'linkn',   ind: 2, py: 'new_node.next = current.next',                              ocr: 'newNode.next = current.next' },
    { id: 'linkc',   ind: 2, py: 'current.next = new_node',                                   ocr: 'current.next = newNode' },
    { id: 'endif',   ind: 1, py: null,                                                        ocr: 'endif' }
  ],
  delete: [
    { id: 'if0',     ind: 1, py: 'if {head} is None:',                  ocr: 'if head == null then' },
    { id: 'retf0',   ind: 2, py: 'return False',                        ocr: 'return false' },
    { id: 'endif0',  ind: 1, py: null,                                  ocr: 'endif' },
    { id: 'ifh',     ind: 1, py: 'if {head}.data == value:',            ocr: 'if head.data == value then' },
    { id: 'movh',    ind: 2, py: '{head} = {head}.next',                ocr: 'head = head.next' },
    { id: 'reth',    ind: 2, py: 'return True',                         ocr: 'return true' },
    { id: 'endifh',  ind: 1, py: null,                                  ocr: 'endif' },
    { id: 'cur',     ind: 1, py: 'current = {head}',                    ocr: 'current = head' },
    { id: 'while',   ind: 1, py: 'while current.next is not None:',     ocr: 'while current.next != null' },
    { id: 'ifn',     ind: 2, py: 'if current.next.data == value:',      ocr: 'if current.next.data == value then' },
    { id: 'skip',    ind: 3, py: 'current.next = current.next.next',    ocr: 'current.next = current.next.next' },
    { id: 'rett',    ind: 3, py: 'return True',                         ocr: 'return true' },
    { id: 'endifn',  ind: 2, py: null,                                  ocr: 'endif' },
    { id: 'move',    ind: 2, py: 'current = current.next',              ocr: 'current = current.next' },
    { id: 'endw',    ind: 1, py: null,                                  ocr: 'endwhile' },
    { id: 'retf',    ind: 1, py: 'return False',                        ocr: 'return false' }
  ],
  search: [
    { id: 'cur',     ind: 1, py: 'current = {head}',                    ocr: 'current = head' },
    { id: 'while',   ind: 1, py: 'while current is not None:',          ocr: 'while current != null' },
    { id: 'if',      ind: 2, py: 'if current.data == value:',           ocr: 'if current.data == value then' },
    { id: 'rett',    ind: 3, py: 'return True',                         ocr: 'return true' },
    { id: 'endif',   ind: 2, py: null,                                  ocr: 'endif' },
    { id: 'move',    ind: 2, py: 'current = current.next',              ocr: 'current = current.next' },
    { id: 'endw',    ind: 1, py: null,                                  ocr: 'endwhile' },
    { id: 'retf',    ind: 1, py: 'return False',                        ocr: 'return false' }
  ],
  traverse: [
    { id: 'cur',     ind: 1, py: 'current = {head}',                    ocr: 'current = head' },
    { id: 'while',   ind: 1, py: 'while current is not None:',          ocr: 'while current != null' },
    { id: 'print',   ind: 2, py: 'print(current.data)',                 ocr: 'print(current.data)' },
    { id: 'move',    ind: 2, py: 'current = current.next',              ocr: 'current = current.next' },
    { id: 'endw',    ind: 1, py: null,                                  ocr: 'endwhile' }
  ],
  nodeInit: NODE_INIT_LINES
};

/** The ids of the nodes in the list, in order. */
const chain = (S) => { const out = []; for (let id = S.head; id !== null; id = S.nodes[id].next) out.push(id); return out; };
const at = (S, id) => chain(S).indexOf(id);

/** At the start of each operation: tidy away nodes left over from the last one, and clear the output. */
function start(S) {
  const live = new Set(chain(S));
  for (const id of Object.keys(S.nodes)) if (!live.has(Number(id))) delete S.nodes[id];
  S.fresh = null;
  S.place = {};
  S.output = [];
}

function* insert(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call insert(${v}). We want to add ${v} in its place, keeping the list in order.` };
  yield { line: 'new', msg: `Create a new node holding ${v}, by calling the Node constructor.` };
  S.place = { [S.nextId]: S.head === null ? 0 : -0.5 };       // the constructor's node waits under the front
  const id = yield* call('new', 'nodeInit', (CL) => nodeInit(S, CL, v), [v]);
  L.new_node = ref(S, id);
  yield { line: 'new', msg: `The constructor has finished, so new_node now refers to the new node holding ${v}.`, hl: id };
  const first = S.head === null || less(v, S.nodes[S.head].data);
  yield {
    line: 'if', hl: S.head ?? id,
    msg: S.head === null ? 'head is empty, so the list is empty and the new node goes first.'
      : first ? `${v} is less than ${S.nodes[S.head].data}, the first item, so the new node goes in front of it.`
        : `The list is not empty and ${v} is not less than ${S.nodes[S.head].data}, the first item, so it goes further along.`
  };
  if (first) {
    yield { line: 'linkh', msg: S.head === null ? 'Set the new node\'s next link to head, which is empty.' : `Link the new node to the node head points to, the one holding ${S.nodes[S.head].data}.`, hl: id };
    S.nodes[id].next = S.head;
    yield { line: 'sethead', msg: 'Point head at the new node. It is now first in the list.', hl: id };
    S.head = id;
  } else {
    yield { line: 'cur', msg: `Start current at the first node, the one holding ${S.nodes[S.head].data}.`, hl: S.head };
    let cur = S.head;
    L.current = ref(S, cur);
    S.place[id] = 0.5;
    for (;;) {
      const nx = S.nodes[cur].next;
      const go = nx !== null && less(S.nodes[nx].data, v);
      yield {
        line: 'while', hl: nx ?? cur,
        msg: nx === null ? `The node holding ${S.nodes[cur].data} is the last, so the new node goes after it.`
          : go ? `The next node holds ${S.nodes[nx].data}, which is less than ${v}, so keep going.`
            : `The next node holds ${S.nodes[nx].data}, which is not less than ${v}, so the new node goes in front of it.`
      };
      if (!go) break;
      yield { line: 'move', msg: `Move current on to the next node, the one holding ${S.nodes[nx].data}.`, hl: nx };
      cur = nx;
      L.current = ref(S, cur);
      S.place[id] = at(S, cur) + 0.5;
    }
    const nx = S.nodes[cur].next;
    yield { line: 'linkn', msg: nx === null ? 'Set the new node\'s next link to current\'s next link, which is empty.' : `Link the new node to the node after current, the one holding ${S.nodes[nx].data}.`, hl: id };
    S.nodes[id].next = nx;
    yield { line: 'linkc', msg: `Link current, the node holding ${S.nodes[cur].data}, to the new node. It is now part of the list.`, hl: cur };
    S.nodes[cur].next = id;
  }
  S.fresh = null;
  S.place = {};
  return { msg: `Inserted ${v}.` };
}

function* del(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call delete(${v}). We want to remove ${v} from the list.` };
  yield { line: 'if0', msg: S.head === null ? 'head is empty, so the list is empty.' : 'head points at a node, so the list is not empty.' };
  if (S.head === null) {
    yield { line: 'retf0', msg: 'There is nothing to delete. Return False.' };
    return { msg: `${v} is not in the list, so nothing was deleted.`, ret: false };
  }
  const h = S.head;
  yield { line: 'ifh', msg: same(S.nodes[h].data, v) ? `The first node holds ${v}.` : `The first node holds ${S.nodes[h].data}, not ${v}.`, hl: h };
  if (same(S.nodes[h].data, v)) {
    yield { line: 'movh', msg: `Point head at the next node instead. The node holding ${v} is no longer linked to anything in the list.`, hl: h };
    S.head = S.nodes[h].next;
    S.place = { [h]: 0 };
    yield { line: 'reth', msg: 'Return True.' };
    return { msg: `Deleted ${v}.`, ret: true };
  }
  yield { line: 'cur', msg: `Start current at the first node, the one holding ${S.nodes[h].data}.`, hl: h };
  let cur = h;
  L.current = ref(S, cur);
  for (;;) {
    const nx = S.nodes[cur].next;
    yield { line: 'while', msg: nx === null ? `The node holding ${S.nodes[cur].data} is the last, so there is nothing left to look at.` : 'current has a next node, so look at it.', hl: nx ?? cur };
    if (nx === null) break;
    const hit = same(S.nodes[nx].data, v);
    yield { line: 'ifn', msg: hit ? `The next node holds ${v}.` : `The next node holds ${S.nodes[nx].data}, not ${v}.`, hl: nx };
    if (hit) {
      const after = S.nodes[nx].next;
      yield { line: 'skip', msg: after === null ? `Set current's next link to empty, skipping the node holding ${v}. current is now the last node.` : `Link current past the node holding ${v}, straight to the one holding ${S.nodes[after].data}.`, hl: cur };
      S.place = { [nx]: at(S, nx) };
      S.nodes[cur].next = after;
      yield { line: 'rett', msg: 'Return True.' };
      return { msg: `Deleted ${v}.`, ret: true };
    }
    yield { line: 'move', msg: `Move current on to the next node, the one holding ${S.nodes[nx].data}.`, hl: nx };
    cur = nx;
    L.current = ref(S, cur);
  }
  yield { line: 'retf', msg: `${v} was not found. Return False.` };
  return { msg: `${v} is not in the list, so nothing was deleted.`, ret: false };
}

function* search(S, L, v) {
  start(S);
  yield { line: 'def', msg: `Call search(${v}). We want to know whether ${v} is in the list.` };
  let cur = S.head;
  yield { line: 'cur', msg: cur === null ? 'Start current at head, which is empty.' : `Start current at the first node, the one holding ${S.nodes[cur].data}.`, hl: cur ?? undefined };
  L.current = ref(S, cur);
  for (;;) {
    yield { line: 'while', msg: cur === null ? 'current is empty, so we have gone past the end of the list.' : 'current points at a node, so look at it.', hl: cur ?? undefined };
    if (cur === null) break;
    const hit = same(S.nodes[cur].data, v);
    yield { line: 'if', msg: hit ? `This node holds ${v}.` : `This node holds ${S.nodes[cur].data}, not ${v}.`, hl: cur };
    if (hit) {
      yield { line: 'rett', msg: 'Found it. Return True.', hl: cur };
      return { msg: `${v} is in the list.`, ret: true };
    }
    const nx = S.nodes[cur].next;
    yield { line: 'move', msg: nx === null ? 'Move current on to the next node. There is none, so current becomes empty.' : `Move current on to the next node, the one holding ${S.nodes[nx].data}.`, hl: nx ?? cur };
    cur = nx;
    L.current = ref(S, cur);
  }
  yield { line: 'retf', msg: `${v} was not found. Return False.` };
  return { msg: `${v} is not in the list.`, ret: false };
}

function* traverse(S, L) {
  start(S);
  yield { line: 'def', msg: 'Call traverse(). We want to output every item, from the first to the last.' };
  let cur = S.head;
  yield { line: 'cur', msg: cur === null ? 'Start current at head, which is empty.' : `Start current at the first node, the one holding ${S.nodes[cur].data}.`, hl: cur ?? undefined };
  L.current = ref(S, cur);
  for (;;) {
    yield { line: 'while', msg: cur === null ? 'current is empty, so we have gone past the end of the list. The loop ends.' : 'current points at a node.', hl: cur ?? undefined };
    if (cur === null) break;
    yield { line: 'print', msg: `Output ${S.nodes[cur].data}.`, hl: cur };
    S.output.push(S.nodes[cur].data);
    const nx = S.nodes[cur].next;
    yield { line: 'move', msg: nx === null ? 'Move current on to the next node. There is none, so current becomes empty.' : `Move current on to the next node, the one holding ${S.nodes[nx].data}.`, hl: nx ?? cur };
    cur = nx;
    L.current = ref(S, cur);
  }
  return { msg: S.output.length ? `Output: ${S.output.join(', ')}` : 'The list is empty, so there is nothing to output.' };
}

function setup(lang, style) {
  const node = nodeClass(lang);
  if (lang === 'py') {
    return style === 'oop'
      ? [...node,
        { ind: 0, text: 'class LinkedList:' },
        { ind: 1, text: 'def __init__(self):' },
        { ind: 2, text: 'self.head = None' },
        { ind: 0, text: 'my_list = LinkedList()' }]
      : [...node, { ind: 0, text: 'head = None' }];
  }
  return style === 'oop'
    ? [...node,
      { ind: 0, text: 'class LinkedList' },
      { ind: 1, text: 'private head' },
      { ind: 1, text: 'public procedure new()' },
      { ind: 2, text: 'head = null' },
      { ind: 1, text: 'endprocedure' },
      { ind: 0, text: 'endclass' },
      { ind: 0, text: 'myList = new LinkedList()' }]
    : [...node, { ind: 0, text: 'global head = null' }];
}

const op = (k, gen) => ({ ...OP_META[k], lines: lines[k], gen });
const convention = {
  id: 'default',
  init(size) { return { size, head: null, nextId: 1, nodes: {}, fresh: null, place: {}, output: [] }; },
  setup,
  ops: { insert: op('insert', insert), delete: op('delete', del), search: op('search', search), traverse: op('traverse', traverse), nodeInit: NODE_INIT_OP }
};

export const linkedList = {
  id: 'linked',
  label: 'Node objects',
  title: 'Linked list',
  noun: 'list',
  pointerKey: null,
  animates: true,
  noSize: true,
  bounded: false,
  clearLabel: 'Clear list',
  valueOp: 'insert',
  opOrder: OP_ORDER,
  opMeta: OP_META,
  /** The values in the list (Search and Delete with an empty box pick one of these). */
  values: (S) => chain(S).map((id) => S.nodes[id].data),
  conventions: { default: convention },
  convention: () => convention,
  createView: (stage) => new LinkedView(stage, { output: true }),
  vars: (S) => [['head', ref(S, S.head)]]
};
