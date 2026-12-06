/* Graph (H446) in three implementations:
   - 'list': vertices numbered 0 to n - 1 with their names in `names` (A, B, C ...) and an adjacency list (graph[v] is
     the list of v's neighbours, in alphabetical order), with a `visited` list;
   - 'matrix': the same with an adjacency matrix (matrix[v][w] is 1 when there is an edge from v to w);
   - 'objects': Vertex objects, each with a name, a list of neighbouring Vertex objects and its own visited attribute,
     the graph holding the list `vertices`. The code is called with a Vertex (the box's letter becomes "Vertex(A)").
   The graph is one of a few examples, picked with the Graph option.

   Depth-first traversal, written recursively (depth_first resets visited, then calls dfs(start); dfs marks and prints
   a vertex, then calls itself on each neighbour not yet visited, each call a frame on the call stack) or iteratively
   (a Stack of vertices still to visit); the Recursive / Iterative switch picks which, as for trees. Breadth-first
   traversal with a Queue: a vertex is marked visited when it joins the queue, so it never joins twice.

   State: { names, pos, edges, directed, adj, matrix, visited, output }. visited is the list (or, for objects, each
   vertex's attribute); pos and edges are for drawing only. */

import { call } from './call.js';
import { stackClass, STACK_LINE, queueClass, QUEUE_LINE } from './tree-shared.js';
import { GraphView } from '../graph-view.js';

/* ---------- the example graphs ---------- */
export const GRAPHS = {
  cycle: {
    label: 'with a cycle',
    names: 'ABCDEF',
    pos: [[90, 70], [290, 40], [130, 250], [310, 190], [500, 80], [500, 270]],
    edges: ['AB', 'AC', 'BD', 'BE', 'CD', 'DF', 'EF']
  },
  tree: {
    label: 'tree-shaped (no cycles)',
    names: 'ABCDEFG',
    pos: [[300, 40], [170, 140], [430, 140], [90, 250], [250, 250], [370, 250], [510, 250]],
    edges: ['AB', 'AC', 'BD', 'BE', 'CF', 'CG']
  },
  parts: {
    label: 'in two parts',
    names: 'ABCDEF',
    pos: [[90, 60], [250, 60], [170, 230], [370, 90], [530, 90], [450, 260]],
    edges: ['AB', 'AC', 'BC', 'DE', 'DF']
  },
  directed: {
    label: 'directed',
    names: 'ABCDEF',
    directed: true,
    pos: [[90, 150], [250, 50], [250, 250], [420, 50], [420, 250], [560, 150]],
    edges: ['AB', 'AC', 'BD', 'CB', 'CE', 'DF', 'EF', 'FC']
  }
};
export const GRAPH_CHOICES = Object.entries(GRAPHS).map(([k, g]) => [k, g.label]);

/** The graph as numbers: each edge [from, to] (both ways when undirected), and each vertex's neighbours in order. */
function build(g) {
  const names = [...g.names];
  const ix = (c) => names.indexOf(c);
  const edges = g.edges.map(([a, b]) => [ix(a), ix(b)]);
  const adj = names.map(() => []);
  for (const [a, b] of edges) { adj[a].push(b); if (!g.directed) adj[b].push(a); }
  adj.forEach((l) => l.sort((x, y) => x - y));
  const matrix = names.map((_, a) => names.map((__, b) => (adj[a].includes(b) ? 1 : 0)));
  return { names, pos: g.pos, edges, directed: !!g.directed, adj, matrix };
}

/* ---------- operations ---------- */
const OP_ORDER = ['depthFirst', 'depthFirstIter', 'breadthFirst'];

/** The name the code uses for the vertex being worked on. */
const vname = (kind) => (kind === 'objects' ? 'vertex' : 'node');

function meta(kind) {
  const v = vname(kind), loopVars = kind === 'matrix' ? ['neighbour'] : ['i', 'neighbour'];
  const assigns = kind === 'objects' ? [] : ['visited'];
  return {
    depthFirst: { label: 'Depth-first', recursive: true, name: { py: 'depth_first', ocr: 'depthFirst' }, kind: 'procedure', params: ['start'], assigns },
    depthFirstIter: {
      label: 'Depth-first', iterative: true, name: { py: 'depth_first_iterative', ocr: 'depthFirstIterative' }, kind: 'procedure', params: ['start'],
      locals: ['stack', v, ...loopVars], assigns
    },
    breadthFirst: {
      label: 'Breadth-first', name: { py: 'breadth_first', ocr: 'breadthFirst' }, kind: 'procedure', params: ['start'],
      locals: ['queue', v, ...loopVars], assigns
    },
    dfs: { label: 'dfs', name: { py: 'dfs', ocr: 'dfs' }, kind: 'procedure', params: [v], locals: loopVars, assigns: [] }
  };
}

/** The lines that differ between the implementations: marking, testing and printing a vertex x. */
function words(kind) {
  if (kind === 'objects') {
    return {
      mark: (x) => ({ py: `${x}.visited = True`, ocr: `${x}.visited = true` }),
      unvisited: (x) => ({ py: `not ${x}.visited`, ocr: `${x}.visited == false` }),
      print: (x) => ({ py: `print(${x}.name)`, ocr: `print(${x}.name)` }),
      reset: [
        { id: 'reset',  ind: 1, py: 'for i in range(len({vertices})):', ocr: 'for i = 0 to vertices.length - 1' },
        { id: 'reset2', ind: 2, py: '{vertices}[i].visited = False',     ocr: 'vertices[i].visited = false' },
        { id: 'resetn', ind: 1, py: null,                                ocr: 'next i' }
      ]
    };
  }
  return {
    mark: (x) => ({ py: `{visited}[${x}] = True`, ocr: `visited[${x}] = true` }),
    unvisited: (x) => ({ py: `not {visited}[${x}]`, ocr: `visited[${x}] == false` }),
    print: (x) => ({ py: `print({names}[${x}])`, ocr: `print(names[${x}])` }),
    // resetting visited: one line in Python, a loop in ERL
    reset: [
      { id: 'reset',  ind: 1, py: '{visited} = [False] * len({names})', ocr: 'for i = 0 to names.length - 1' },
      { id: 'reset2', ind: 2, py: null,                                  ocr: 'visited[i] = false' },
      { id: 'resetn', ind: 1, py: null,                                  ocr: 'next i' }
    ]
  };
}

/** The listings. The adjacency list and the vertex objects go through the neighbours by position; the matrix tries
    every vertex. */
function listings(kind) {
  const v = vname(kind), W = words(kind);
  const ifNot = (x) => ({ py: `if ${W.unvisited(x).py}:`, ocr: `if ${W.unvisited(x).ocr} then` });
  // the loop over v's neighbours, at indent d, doing `acts` (lines) for each one not yet visited
  const loop = (d, acts) => {
    const body = acts.map((a) => ({ ...a, ind: d + 2 }));
    if (kind === 'matrix') {
      return [
        { id: 'for',  ind: d,     py: 'for neighbour in range(len({names})):', ocr: 'for neighbour = 0 to names.length - 1' },
        { id: 'if',   ind: d + 1, py: `if {matrix}[${v}][neighbour] == 1 and ${W.unvisited('neighbour').py}:`, ocr: `if matrix[${v}, neighbour] == 1 and ${W.unvisited('neighbour').ocr} then` },
        ...body,
        { id: 'endif', ind: d + 1, py: null, ocr: 'endif' },
        { id: 'next', ind: d,     py: null, ocr: 'next neighbour' }
      ];
    }
    const of = kind === 'objects' ? { py: `${v}.neighbours`, ocr: `${v}.neighbours` } : { py: `{graph}[${v}]`, ocr: `graph[${v}]` };
    return [
      { id: 'for',  ind: d,     py: `for i in range(len(${of.py})):`, ocr: `for i = 0 to ${of.ocr}.length - 1` },
      { id: 'get',  ind: d + 1, py: `neighbour = ${of.py}[i]`,        ocr: `neighbour = ${of.ocr}[i]` },
      { id: 'if',   ind: d + 1, ...ifNot('neighbour') },
      ...body,
      { id: 'endif', ind: d + 1, py: null, ocr: 'endif' },
      { id: 'next', ind: d,     py: null, ocr: 'next i' }
    ];
  };
  return {
    depthFirst: [...W.reset, { id: 'call0', ind: 1, py: '{dfs}(start)', ocr: 'dfs(start)' }],
    dfs: [
      { id: 'mark',  ind: 1, ...W.mark(v) },
      { id: 'print', ind: 1, ...W.print(v) },
      ...loop(1, [{ id: 'call', py: '{dfs}(neighbour)', ocr: 'dfs(neighbour)' }])
    ],
    depthFirstIter: [
      ...W.reset,
      STACK_LINE,
      { id: 'push0', ind: 1, py: 'stack.push(start)',            ocr: 'stack.push(start)' },
      { id: 'while', ind: 1, py: 'while not stack.is_empty():',  ocr: 'while stack.isEmpty() == false' },
      { id: 'pop',   ind: 2, py: `${v} = stack.pop()`,           ocr: `${v} = stack.pop()` },
      { id: 'ifv',   ind: 2, ...ifNot(v) },
      { id: 'mark',  ind: 3, ...W.mark(v) },
      { id: 'print', ind: 3, ...W.print(v) },
      ...loop(3, [{ id: 'push', py: 'stack.push(neighbour)', ocr: 'stack.push(neighbour)' }]),
      { id: 'endifv', ind: 2, py: null, ocr: 'endif' },
      { id: 'endw',  ind: 1, py: null, ocr: 'endwhile' }
    ],
    breadthFirst: [
      ...W.reset,
      QUEUE_LINE,
      { id: 'mark0', ind: 1, ...W.mark('start') },
      { id: 'enq0',  ind: 1, py: 'queue.enqueue(start)',         ocr: 'queue.enqueue(start)' },
      { id: 'while', ind: 1, py: 'while not queue.is_empty():',  ocr: 'while queue.isEmpty() == false' },
      { id: 'deq',   ind: 2, py: `${v} = queue.dequeue()`,       ocr: `${v} = queue.dequeue()` },
      { id: 'print', ind: 2, ...W.print(v) },
      ...loop(2, [
        { id: 'markn', ...W.mark('neighbour') },
        { id: 'enq',   py: 'queue.enqueue(neighbour)', ocr: 'queue.enqueue(neighbour)' }
      ]),
      { id: 'endw',  ind: 1, py: null, ocr: 'endwhile' }
    ]
  };
}

const nm = (S, v) => S.names[v];

/** How the code sees vertex v: its number, or for objects a reference to it, "Vertex(A)". */
const refOf = (kind) => (kind === 'objects' ? (S, v) => `Vertex(${S.names[v]})` : (S, v) => v);
/** The vertex an argument names (its number), or -1. */
const indexOf = (kind) => (kind === 'objects'
  ? (S, a) => { const m = /^Vertex\((.+)\)$/.exec(String(a)); return m ? S.names.indexOf(m[1]) : -1; }
  : (S, a) => (Number.isInteger(a) && a >= 0 && a < S.names.length ? a : -1));

const refuse = (S, start) => ({ msg: `There is no vertex ${start} in this graph. Its vertices are ${S.names.join(', ')}.` });

const ops = (kind) => {
  const R = refOf(kind), ix = indexOf(kind), V = vname(kind);
  const list = (S, xs) => `[${xs.map((x) => R(S, x)).join(', ')}]`;
  /** "1, B" for a numbered vertex, "Vertex(B)" for an object. */
  const who = (S, v) => (kind === 'objects' ? R(S, v) : `${v}, ${nm(S, v)}`);

  /** The steps of looking at each neighbour of `node`; `act(w)` runs for each one not yet visited. */
  function* neighbours(S, L, node, act) {
    const ws = kind === 'matrix' ? S.names.map((_, w) => w) : S.adj[node];
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i];
      if (kind !== 'matrix') {
        yield { line: 'for', msg: `Look at ${nm(S, node)}'s neighbour number ${i}.`, hl: { node } };
        L.i = i;
        yield { line: 'get', msg: kind === 'objects' ? `That is ${R(S, w)}.` : `That is ${nm(S, w)} (vertex ${w}).`, hl: { node, edge: [node, w] } };
        L.neighbour = R(S, w);
        yield { line: 'if', msg: S.visited[w] ? `${nm(S, w)} has already been visited, so skip it.` : `${nm(S, w)} has not been visited yet.`, hl: { node, edge: [node, w] } };
      } else {
        yield { line: 'for', msg: `Try vertex ${w}, ${nm(S, w)}.`, hl: { node, cell: [node, w] } };
        L.neighbour = w;
        const e = S.matrix[node][w] === 1;
        yield {
          line: 'if', hl: { node, cell: [node, w], edge: e ? [node, w] : undefined },
          msg: !e ? `matrix[${node}][${w}] is 0: there is no edge from ${nm(S, node)} to ${nm(S, w)}.`
            : S.visited[w] ? `There is an edge to ${nm(S, w)}, but it has already been visited.` : `There is an edge to ${nm(S, w)}, and it has not been visited yet.`
        };
        if (!e) continue;
      }
      if (!S.visited[w]) yield* act(w);
    }
    yield { line: 'for', msg: `No more vertices to look at from ${nm(S, node)}.`, hl: { node } };
  }

  function* reset(S) {
    S.output = [];
    if (kind !== 'objects') {
      yield { line: 'reset', msg: 'Start with no vertex visited.' };
      S.visited = S.names.map(() => false);
      return;
    }
    // each vertex has its own visited attribute, so go through them all
    for (let i = 0; i < S.names.length; i++) {
      yield { line: 'reset', msg: `Vertex number ${i} in the list is ${R(S, i)}.`, hl: { node: i } };
      yield { line: 'reset2', msg: `Set ${nm(S, i)}'s visited attribute to False.`, hl: { node: i } };
      S.visited[i] = false;
    }
    yield { line: 'reset', msg: 'Every vertex is now marked not visited.' };
  }

  function* dfs(S, L, node) {
    yield { line: 'def', msg: `Call dfs(${R(S, node)})${kind === 'objects' ? '' : `, on ${nm(S, node)}`}.`, hl: { node } };
    yield { line: 'mark', msg: `Mark ${nm(S, node)} as visited.`, hl: { node } };
    S.visited[node] = true;
    yield { line: 'print', msg: `Output ${nm(S, node)}.`, hl: { node } };
    S.output.push(nm(S, node));
    yield* neighbours(S, L, node, function* (w) {
      yield { line: 'call', msg: `Call dfs on ${nm(S, w)}. ${nm(S, node)}'s call waits until it returns.`, hl: { node, edge: [node, w] } };
      yield* call('call', 'dfs', (CL) => dfs(S, CL, w), [R(S, w)]);
    });
    return { msg: '' };
  }
  function* depthFirst(S, L, arg) {
    const start = ix(S, arg);
    if (start < 0) return refuse(S, arg);
    yield { line: 'def', msg: `Call depth_first(${R(S, start)}), starting from ${nm(S, start)}.` };
    yield* reset(S);
    yield { line: 'call0', msg: `Call dfs on the start vertex, ${nm(S, start)}.`, hl: { node: start } };
    yield* call('call0', 'dfs', (CL) => dfs(S, CL, start), [R(S, start)]);
    return { msg: 'Depth-first traversal finished.' };
  }
  function* depthFirstIter(S, L, arg) {
    const start = ix(S, arg);
    if (start < 0) return refuse(S, arg);
    yield { line: 'def', msg: `Call depth_first_iterative(${R(S, start)}), starting from ${nm(S, start)}.` };
    yield* reset(S);
    const st = [];
    yield { line: 'stack', msg: 'Make an empty stack for the vertices still to visit.' };
    L.stack = list(S, st);
    yield { line: 'push0', msg: `Push the start vertex, ${nm(S, start)}.`, hl: { node: start } };
    st.push(start); L.stack = list(S, st);
    for (;;) {
      yield { line: 'while', msg: st.length ? 'The stack is not empty.' : 'The stack is empty, so the traversal is finished.' };
      if (!st.length) break;
      const v = st[st.length - 1];
      yield { line: 'pop', msg: `Pop the top of the stack: ${who(S, v)}.`, hl: { node: v } };
      st.pop(); L[V] = R(S, v); L.stack = list(S, st);
      yield { line: 'ifv', msg: S.visited[v] ? `${nm(S, v)} has already been visited, so do nothing with it.` : `${nm(S, v)} has not been visited yet.`, hl: { node: v } };
      if (S.visited[v]) continue;
      yield { line: 'mark', msg: `Mark ${nm(S, v)} as visited.`, hl: { node: v } };
      S.visited[v] = true;
      yield { line: 'print', msg: `Output ${nm(S, v)}.`, hl: { node: v } };
      S.output.push(nm(S, v));
      yield* neighbours(S, L, v, function* (w) {
        yield { line: 'push', msg: `Push ${nm(S, w)} to visit later.`, hl: { node: v, edge: [v, w] } };
        st.push(w); L.stack = list(S, st);
      });
    }
    return { msg: 'Depth-first traversal finished.' };
  }
  function* breadthFirst(S, L, arg) {
    const start = ix(S, arg);
    if (start < 0) return refuse(S, arg);
    yield { line: 'def', msg: `Call breadth_first(${R(S, start)}), starting from ${nm(S, start)}.` };
    yield* reset(S);
    const q = [];
    yield { line: 'queue', msg: 'Make an empty queue for the vertices waiting to be output.' };
    L.queue = list(S, q);
    yield { line: 'mark0', msg: `Mark the start vertex, ${nm(S, start)}, as visited, so it is never queued again.`, hl: { node: start } };
    S.visited[start] = true;
    yield { line: 'enq0', msg: `Enqueue ${nm(S, start)}.`, hl: { node: start } };
    q.push(start); L.queue = list(S, q);
    for (;;) {
      yield { line: 'while', msg: q.length ? 'The queue is not empty.' : 'The queue is empty, so the traversal is finished.' };
      if (!q.length) break;
      const v = q[0];
      yield { line: 'deq', msg: `Dequeue the front of the queue: ${who(S, v)}.`, hl: { node: v } };
      q.shift(); L[V] = R(S, v); L.queue = list(S, q);
      yield { line: 'print', msg: `Output ${nm(S, v)}.`, hl: { node: v } };
      S.output.push(nm(S, v));
      yield* neighbours(S, L, v, function* (w) {
        yield { line: 'markn', msg: `Mark ${nm(S, w)} as visited now, as it joins the queue.`, hl: { node: v, edge: [v, w] } };
        S.visited[w] = true;
        yield { line: 'enq', msg: `Enqueue ${nm(S, w)}, to be output after the vertices already in the queue.`, hl: { node: v, edge: [v, w] } };
        q.push(w); L.queue = list(S, q);
      });
    }
    return { msg: 'Breadth-first traversal finished.' };
  }
  return { depthFirst, depthFirstIter, breadthFirst, dfs };
};

/* ---------- setup ---------- */
const pyList = (a) => `[${a.join(', ')}]`;
const quoted = (S) => `[${S.names.map((c) => `"${c}"`).join(', ')}]`;

/** Vertex objects: the Vertex class, then a variable per vertex (a, b ...), then their neighbours. */
function objectSetup(g, lang, style) {
  const out = [], vars = g.names.map((c) => c.toLowerCase());
  const nbrs = (v) => pyList(g.adj[v].map((w) => vars[w]));
  if (lang === 'py') {
    out.push(
      { ind: 0, text: 'class Vertex:' },
      { ind: 1, text: 'def __init__(self, name):' },
      { ind: 2, text: 'self.name = name' },
      { ind: 2, text: 'self.neighbours = []' },
      { ind: 2, text: 'self.visited = False' }
    );
    if (style === 'oop') out.push({ ind: 0, text: 'class Graph:' }, { ind: 1, text: 'def __init__(self, vertices):' }, { ind: 2, text: 'self.vertices = vertices' });
    g.names.forEach((c, v) => out.push({ ind: 0, text: `${vars[v]} = Vertex("${c}")` }));
  } else {
    out.push(
      { ind: 0, text: 'class Vertex' },
      { ind: 1, text: 'public name' },
      { ind: 1, text: 'public neighbours' },
      { ind: 1, text: 'public visited' },
      { ind: 1, text: 'public procedure new(pName)' },
      { ind: 2, text: 'name = pName' },
      { ind: 2, text: 'neighbours = []' },
      { ind: 2, text: 'visited = false' },
      { ind: 1, text: 'endprocedure' },
      { ind: 0, text: 'endclass' }
    );
    if (style === 'oop') {
      out.push(
        { ind: 0, text: 'class Graph' },
        { ind: 1, text: 'private vertices' },
        { ind: 1, text: 'public procedure new(pVertices)' },
        { ind: 2, text: 'vertices = pVertices' },
        { ind: 1, text: 'endprocedure' },
        { ind: 0, text: 'endclass' }
      );
    }
    g.names.forEach((c, v) => out.push({ ind: 0, text: `${vars[v]} = new Vertex("${c}")` }));
  }
  g.names.forEach((c, v) => out.push({ ind: 0, text: `${vars[v]}.neighbours = ${nbrs(v)}` }));
  const all = pyList(vars);
  if (style === 'oop') out.push({ ind: 0, text: lang === 'py' ? `my_graph = Graph(${all})` : `myGraph = new Graph(${all})` });
  else out.push({ ind: 0, text: `vertices = ${all}` });
  return out;
}

function setupLines(kind, g, lang, style, trav) {
  const n = g.names.length;
  const out = [];
  if (trav === 'iter') out.push(...stackClass(lang, n * n));
  out.push(...queueClass(lang, n));
  if (kind === 'objects') return [...out, ...objectSetup(g, lang, style)];
  const list = kind === 'list';
  if (lang === 'py') {
    const base = style === 'oop' ? 2 : 0, pre = style === 'oop' ? 'self.' : '';
    if (style === 'oop') out.push({ ind: 0, text: 'class Graph:' }, { ind: 1, text: 'def __init__(self):' });
    out.push({ ind: base, text: `${pre}names = ${quoted(g)}` });
    if (list) out.push({ ind: base, text: `${pre}graph = ${pyList(g.adj.map(pyList))}` });
    else {
      out.push({ ind: base, text: `${pre}matrix = [` });
      g.matrix.forEach((r, k) => out.push({ ind: base + 1, text: pyList(r) + (k < g.matrix.length - 1 ? ',' : '') }));
      out.push({ ind: base, text: ']' });
    }
    out.push({ ind: base, text: `${pre}visited = []` });
    if (style === 'oop') out.push({ ind: 0, text: 'my_graph = Graph()' });
    return out;
  }
  // ERL
  const body = [`names = ${quoted(g)}`, `array visited[${n}]`];
  if (list) body.push(`graph = ${pyList(g.adj.map(pyList))}`);
  else {
    body.push(`array matrix[${n}, ${n}]`);
    g.matrix.forEach((r, a) => r.forEach((v, b) => body.push(`matrix[${a}, ${b}] = ${v}`)));
  }
  if (style === 'oop') {
    out.push({ ind: 0, text: 'class Graph' });
    body.filter((t) => t.startsWith('array')).forEach((t) => out.push({ ind: 1, text: `private ${t}` }));
    out.push({ ind: 1, text: 'private names' });
    if (list) out.push({ ind: 1, text: 'private graph' });
    out.push({ ind: 1, text: 'public procedure new()' });
    body.filter((t) => !t.startsWith('array')).forEach((t) => out.push({ ind: 2, text: t }));
    out.push({ ind: 1, text: 'endprocedure' }, { ind: 0, text: 'endclass' }, { ind: 0, text: 'myGraph = new Graph()' });
  } else body.forEach((t) => out.push({ ind: 0, text: t.startsWith('array') ? `global ${t}` : t }));
  return out;
}

/* ---------- descriptors ---------- */
const IMPL = {
  list:    { id: 'adjlist',   label: 'Adjacency list',   title: 'Graph (adjacency list)' },
  matrix:  { id: 'adjmatrix', label: 'Adjacency matrix', title: 'Graph (adjacency matrix)' },
  objects: { id: 'objects',   label: 'Vertex objects',   title: 'Graph (vertex objects)' }
};

function graphImplementation(kind) {
  const M = meta(kind), lines = listings(kind), gens = ops(kind), R = refOf(kind);
  const conventions = Object.fromEntries(Object.entries(GRAPHS).map(([key, g]) => {
    const G = build(g);
    return [key, {
      id: key,
      // vertex objects start with their visited attributes False; the list is made by the traversal
      init() { return { ...structuredClone(G), visited: kind === 'objects' ? G.names.map(() => false) : [], output: [] }; },
      setup: (lang, style, size, opts = {}) => setupLines(kind, G, lang, style, opts.trav),
      ops: Object.fromEntries(Object.keys(M).map((k) => [k, { ...M[k], lines: lines[k], gen: gens[k] }]))
    }];
  }));
  return {
    ...IMPL[kind],
    noun: 'graph',
    pointerKey: null,
    noSize: true,
    bounded: false,
    clearLabel: 'Reset graph',
    valueOp: 'depthFirst',
    pickExisting: true,                 // an empty box picks one of the vertices
    opOrder: OP_ORDER,
    opMeta: M,
    values: (S) => [...S.names],
    /** The box takes a vertex's name (A, b ...); the code is called with its number, or the Vertex object. */
    parseArg: (raw, S) => { const i = S.names.indexOf(String(raw).trim().toUpperCase()); return i >= 0 ? R(S, i) : String(raw).trim(); },
    conventions,
    convention: (get) => conventions[get('graph')],
    options: [{ key: 'graph', label: 'Graph', choices: GRAPH_CHOICES }],
    createView: (stage) => new GraphView(stage, { mode: kind }),
    vars: (S) => (kind === 'objects' ? [['vertices', S.names.map((_, v) => R(S, v))]] : [['visited', S.visited]])
  };
}

export const graphList = graphImplementation('list');
export const graphMatrix = graphImplementation('matrix');
export const graphObjects = graphImplementation('objects');
