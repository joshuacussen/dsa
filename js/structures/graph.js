/* Graph (H446): vertices numbered 0 to n - 1 with their names in `names` (A, B, C ...), stored as an adjacency list
   (graph[v] is the list of v's neighbours, in alphabetical order) or an adjacency matrix (matrix[v][w] is 1 when there
   is an edge from v to w). The graph is one of a few examples, picked with the Graph option.

   Depth-first traversal, written recursively (depth_first resets visited, then calls dfs(start); dfs marks and prints
   a vertex, then calls itself on each neighbour not yet visited, each call a frame on the call stack) or iteratively
   (a Stack of vertices still to visit). The Recursive / Iterative switch picks which, as for trees.

   State: { names, pos, edges, directed, adj | matrix, visited, output }. pos and edges are for drawing only. */

import { call } from './call.js';
import { stackClass, STACK_LINE } from './tree-shared.js';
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
const OP_ORDER = ['depthFirst', 'depthFirstIter'];

function meta(kind) {
  const list = kind === 'list';
  return {
    depthFirst: { label: 'Depth-first', recursive: true, name: { py: 'depth_first', ocr: 'depthFirst' }, kind: 'procedure', params: ['start'], assigns: ['visited'] },
    depthFirstIter: {
      label: 'Depth-first', iterative: true, name: { py: 'depth_first_iterative', ocr: 'depthFirstIterative' }, kind: 'procedure', params: ['start'],
      locals: list ? ['stack', 'node', 'i', 'neighbour'] : ['stack', 'node', 'neighbour'], assigns: ['visited']
    },
    dfs: { label: 'dfs', name: { py: 'dfs', ocr: 'dfs' }, kind: 'procedure', params: ['node'], locals: list ? ['i', 'neighbour'] : ['neighbour'], assigns: [] }
  };
}

// resetting visited: one line in Python, a loop in ERL
const RESET = [
  { id: 'reset',  ind: 1, py: '{visited} = [False] * len({names})', ocr: 'for i = 0 to names.length - 1' },
  { id: 'reset2', ind: 2, py: null,                                  ocr: 'visited[i] = false' },
  { id: 'resetn', ind: 1, py: null,                                  ocr: 'next i' }
];

/** The listings. The adjacency list goes through graph[node] by position; the matrix tries every vertex. */
function listings(kind) {
  const list = kind === 'list';
  // the loop over a vertex's neighbours, at indent d, doing `act` (a line) for each one not yet visited
  const loop = (d, act) => (list
    ? [
      { id: 'for',  ind: d,     py: 'for i in range(len({graph}[node])):', ocr: 'for i = 0 to graph[node].length - 1' },
      { id: 'get',  ind: d + 1, py: 'neighbour = {graph}[node][i]',        ocr: 'neighbour = graph[node][i]' },
      { id: 'if',   ind: d + 1, py: 'if not {visited}[neighbour]:',        ocr: 'if visited[neighbour] == false then' },
      { ...act, ind: d + 2 },
      { id: 'endif', ind: d + 1, py: null, ocr: 'endif' },
      { id: 'next', ind: d,     py: null, ocr: 'next i' }
    ]
    : [
      { id: 'for',  ind: d,     py: 'for neighbour in range(len({names})):', ocr: 'for neighbour = 0 to names.length - 1' },
      { id: 'if',   ind: d + 1, py: 'if {matrix}[node][neighbour] == 1 and not {visited}[neighbour]:', ocr: 'if matrix[node, neighbour] == 1 and visited[neighbour] == false then' },
      { ...act, ind: d + 2 },
      { id: 'endif', ind: d + 1, py: null, ocr: 'endif' },
      { id: 'next', ind: d,     py: null, ocr: 'next neighbour' }
    ]);
  return {
    depthFirst: [...RESET, { id: 'call0', ind: 1, py: '{dfs}(start)', ocr: 'dfs(start)' }],
    dfs: [
      { id: 'mark',  ind: 1, py: '{visited}[node] = True', ocr: 'visited[node] = true' },
      { id: 'print', ind: 1, py: 'print({names}[node])',   ocr: 'print(names[node])' },
      ...loop(1, { id: 'call', py: '{dfs}(neighbour)', ocr: 'dfs(neighbour)' })
    ],
    depthFirstIter: [
      ...RESET,
      STACK_LINE,
      { id: 'push0', ind: 1, py: 'stack.push(start)',            ocr: 'stack.push(start)' },
      { id: 'while', ind: 1, py: 'while not stack.is_empty():',  ocr: 'while stack.isEmpty() == false' },
      { id: 'pop',   ind: 2, py: 'node = stack.pop()',           ocr: 'node = stack.pop()' },
      { id: 'ifv',   ind: 2, py: 'if not {visited}[node]:',      ocr: 'if visited[node] == false then' },
      { id: 'mark',  ind: 3, py: '{visited}[node] = True',       ocr: 'visited[node] = true' },
      { id: 'print', ind: 3, py: 'print({names}[node])',         ocr: 'print(names[node])' },
      ...loop(3, { id: 'push', py: 'stack.push(neighbour)', ocr: 'stack.push(neighbour)' }),
      { id: 'endifv', ind: 2, py: null, ocr: 'endif' },
      { id: 'endw',  ind: 1, py: null, ocr: 'endwhile' }
    ]
  };
}

const nm = (S, v) => S.names[v];
const showStack = (st) => `[${st.join(', ')}]`;

/** Turn the start vertex away (before any step) when there is no such vertex. */
const bad = (S, start) => !(Number.isInteger(start) && start >= 0 && start < S.names.length);
const refuse = (S, start) => ({ msg: `There is no vertex ${start} in this graph. Its vertices are ${S.names.join(', ')}.` });

/** The steps of looking at each neighbour of `node`; `act(w)` runs for each one not yet visited. */
function* neighbours(kind, S, L, node, act) {
  const list = kind === 'list';
  const ws = list ? S.adj[node] : S.names.map((_, w) => w);
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (list) {
      yield { line: 'for', msg: `Look at ${nm(S, node)}'s neighbour number ${i}.`, hl: { node } };
      L.i = i;
      yield { line: 'get', msg: `That is ${nm(S, w)} (vertex ${w}).`, hl: { node, edge: [node, w] } };
      L.neighbour = w;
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

function* reset(S, L) {
  yield { line: 'reset', msg: 'Start with no vertex visited.' };
  S.visited = S.names.map(() => false);
  S.output = [];
}

const ops = (kind) => {
  function* dfs(S, L, node) {
    yield { line: 'def', msg: `Call dfs(${node}), on ${nm(S, node)}.`, hl: { node } };
    yield { line: 'mark', msg: `Mark ${nm(S, node)} as visited.`, hl: { node } };
    S.visited[node] = true;
    yield { line: 'print', msg: `Output ${nm(S, node)}.`, hl: { node } };
    S.output.push(nm(S, node));
    yield* neighbours(kind, S, L, node, function* (w) {
      yield { line: 'call', msg: `Call dfs on ${nm(S, w)}. ${nm(S, node)}'s call waits until it returns.`, hl: { node, edge: [node, w] } };
      yield* call('call', 'dfs', (CL) => dfs(S, CL, w), [w]);
    });
    return { msg: '' };
  }
  function* depthFirst(S, L, start) {
    if (bad(S, start)) return refuse(S, start);
    yield { line: 'def', msg: `Call depth_first(${start}), starting from ${nm(S, start)}.` };
    yield* reset(S, L);
    yield { line: 'call0', msg: `Call dfs on the start vertex, ${nm(S, start)}.`, hl: { node: start } };
    yield* call('call0', 'dfs', (CL) => dfs(S, CL, start), [start]);
    return { msg: 'Depth-first traversal finished.' };
  }
  function* depthFirstIter(S, L, start) {
    if (bad(S, start)) return refuse(S, start);
    yield { line: 'def', msg: `Call depth_first_iterative(${start}), starting from ${nm(S, start)}.` };
    yield* reset(S, L);
    const st = [];
    yield { line: 'stack', msg: 'Make an empty stack for the vertices still to visit.' };
    L.stack = showStack(st);
    yield { line: 'push0', msg: `Push the start vertex, ${nm(S, start)}.`, hl: { node: start } };
    st.push(start); L.stack = showStack(st);
    for (;;) {
      yield { line: 'while', msg: st.length ? 'The stack is not empty.' : 'The stack is empty, so the traversal is finished.' };
      if (!st.length) break;
      const v = st[st.length - 1];
      yield { line: 'pop', msg: `Pop the top of the stack: ${v}, ${nm(S, v)}.`, hl: { node: v } };
      st.pop(); L.node = v; L.stack = showStack(st);
      yield { line: 'ifv', msg: S.visited[v] ? `${nm(S, v)} has already been visited, so do nothing with it.` : `${nm(S, v)} has not been visited yet.`, hl: { node: v } };
      if (S.visited[v]) continue;
      yield { line: 'mark', msg: `Mark ${nm(S, v)} as visited.`, hl: { node: v } };
      S.visited[v] = true;
      yield { line: 'print', msg: `Output ${nm(S, v)}.`, hl: { node: v } };
      S.output.push(nm(S, v));
      yield* neighbours(kind, S, L, v, function* (w) {
        yield { line: 'push', msg: `Push ${nm(S, w)} to visit later.`, hl: { node: v, edge: [v, w] } };
        st.push(w); L.stack = showStack(st);
      });
    }
    return { msg: 'Depth-first traversal finished.' };
  }
  return { depthFirst, depthFirstIter, dfs };
};

/* ---------- setup ---------- */
const pyList = (a) => `[${a.join(', ')}]`;
const quoted = (S) => `[${S.names.map((c) => `"${c}"`).join(', ')}]`;

function setupLines(kind, g, lang, style, trav) {
  const list = kind === 'list';
  const out = [];
  if (trav === 'iter') out.push(...stackClass(lang, g.names.length * g.names.length));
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
  const n = g.names.length;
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
function graphImplementation(kind) {
  const M = meta(kind), lines = listings(kind), gens = ops(kind);
  const conventions = Object.fromEntries(Object.entries(GRAPHS).map(([key, g]) => {
    const G = build(g);
    return [key, {
      id: key,
      init() { return { ...structuredClone(G), visited: [], output: [] }; },
      setup: (lang, style, size, opts = {}) => setupLines(kind, G, lang, style, opts.trav),
      ops: Object.fromEntries(Object.keys(M).map((k) => [k, { ...M[k], lines: lines[k], gen: gens[k] }]))
    }];
  }));
  return {
    id: kind === 'list' ? 'adjlist' : 'adjmatrix',
    label: kind === 'list' ? 'Adjacency list' : 'Adjacency matrix',
    title: `Graph (adjacency ${kind})`,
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
    /** The box takes a vertex's name (A, b ...); the code is called with its number. */
    parseArg: (raw, S) => { const i = S.names.indexOf(String(raw).trim().toUpperCase()); return i >= 0 ? i : String(raw).trim(); },
    conventions,
    convention: (get) => conventions[get('graph')],
    options: [{ key: 'graph', label: 'Graph', choices: GRAPH_CHOICES }],
    createView: (stage) => new GraphView(stage, { matrix: kind === 'matrix' }),
    vars: (S) => [['visited', S.visited]]
  };
}

export const graphList = graphImplementation('list');
export const graphMatrix = graphImplementation('matrix');
