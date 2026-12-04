/* What the linked stack and the linked queue have in common: nodes with a data cell and a next
   link, the Node constructor (shown as a call frame), and how nodes are tidied and described.

   State: { head: id|null, [tail: id|null,] nextId, nodes: { id: { id, data, next: id|null } }, fresh: id|null }. */

/** How a reference to a node reads in the watch window. */
export const ref = (S, id) => (id === null ? null : `Node(${S.nodes[id].data})`);

/** Nodes left over from an earlier pop (no longer linked) are tidied away when the next operation starts. */
export function prune(S) {
  const live = new Set();
  for (let id = S.head; id !== null; id = S.nodes[id].next) live.add(id);
  for (const id of Object.keys(S.nodes)) if (!live.has(Number(id))) delete S.nodes[id];
  S.fresh = null;
}

/** The Node constructor. The empty node exists as soon as it is called; __init__ then fills it in. Returns the node's id. */
export function* nodeInit(S, L, v) {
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


/** The Node constructor as an operation: __init__ in Python, new in ERL (whose parameter is pData). It has no button. */
export const NODE_INIT_META = { label: 'Node', name: { py: '__init__', ocr: 'new' }, kind: 'procedure', ctor: true, params: ['data'], ocrParams: ['pData'], assigns: [] };
export const NODE_INIT_LINES = [
  { id: 'data',  ind: 1, py: 'self.data = data',  ocr: 'data = pData' },
  { id: 'next',  ind: 1, py: 'self.next = None',  ocr: 'next = null' }
];
export const NODE_INIT_OP = { ...NODE_INIT_META, lines: NODE_INIT_LINES, gen: nodeInit };

/** The Node class, as it appears in a setup listing. */
export function nodeClass(lang) {
  if (lang === 'py') {
    return [
      { ind: 0, text: 'class Node:' },
      { ind: 1, text: 'def __init__(self, data):' },
      { ind: 2, text: 'self.data = data' },
      { ind: 2, text: 'self.next = None' }
    ];
  }
  return [
    { ind: 0, text: 'class Node' },
    { ind: 1, text: 'public data' },
    { ind: 1, text: 'public next' },
    { ind: 1, text: 'public procedure new(pData)' },
    { ind: 2, text: 'data = pData' },
    { ind: 2, text: 'next = null' },
    { ind: 1, text: 'endprocedure' },
    { ind: 0, text: 'endclass' }
  ];
}
