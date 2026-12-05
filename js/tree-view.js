/* Draws a binary tree in an SVG stage, and the data it is stored in (an array or an adjacency matrix)
   in a second stage underneath.

   The layout is the usual compact one (as in a textbook): each parent sits centred over its two children,
   and a subtree is pushed only as far from its sibling as it must be for nodes on the same level to be a
   slot apart, so nodes on different levels can share a column. A level down is a row down. Inserting or
   deleting can move nodes along (animated). The drawing is never shrunk below MIN_SCALE: a tree too wide
   for that scrolls sideways instead, starting centred on the root.

   The two parts are kept apart so that the data never moves: the tree's area keeps the same shape
   (a deeper or wider tree is drawn smaller inside it), and the data has its own area with fixed cells,
   so a slot or a matrix cell stays in the same place on the page whatever the tree does.
   drawArray draws the array (root at index 0, children of index i at 2i+1 and 2i+2).

   It knows the shape of the state (S.root, S.nodes, S.fresh, S.visited, S.output) but nothing about
   how operations work. Same interface as the other views: build(size) and render(S, convention, hl,
   opts), where hl is the id of a node to highlight. */

import { SvgStage } from './svg-stage.js';

const MIN_SCALE = 0.7;     // smallest drawing scale (below this the text is too small to read)
const SLOT_W = 56, W = 16 * SLOT_W, ROW_Y = 62, R = 21, CELL_H = 34, PER_ROW = 16;
// the tree's area when there is a data area under it: room for seven levels (all the array can hold), so it never grows
// (its top is fixed just above where the root is drawn, so a tree never slides up or down inside it)
const TREE_Y = ROW_Y - R - 14, TREE_W = W + 40, TREE_H = 6 * ROW_Y + 2 * R + 40;

/** The array under the tree, 16 slots to a row (more slots add rows below, so a slot never moves). */
export function drawArray({ g, S, hl, pos }) {
  const byIdx = new Map([...pos].map(([id, p]) => [p.idx, id]));
  for (let i = 0; i < S.size; i++) {
    const x = (i % PER_ROW) * SLOT_W, y = Math.floor(i / PER_ROW) * (CELL_H + 22);
    const id = byIdx.get(i);
    const grp = g.group('tcell' + ((id !== undefined && hl === id) || S.hlSlot === i ? ' hl' : '') + (id === undefined ? ' empty' : ''));
    grp.appendChild(g.rect(x + 2, y + 14, SLOT_W - 4, CELL_H, 'cellbox'));
    grp.appendChild(g.text(x + SLOT_W / 2, y + 6, i, 'idx'));
    if (id !== undefined) grp.appendChild(g.text(x + SLOT_W / 2, y + 14 + CELL_H / 2, S.nodes[id].data, 'val'));
  }
  return { w: W };            // always the full width of a row, so the cells stay the same size
}

// node objects (opts.objects): a left pointer, the data and a right pointer, joined by arrows
const O_SLOT = 84, O_W = 16 * O_SLOT, O_ROW = 88, O_H = 34, O_PTR = 20, O_DATA = 40, O_NODE = 2 * O_PTR + O_DATA, O_ROOT_GAP = 52;

/** Widen viewBox b so that x = cx is in its middle (the root stays in the middle as the tree grows on either side). */
function centred(b, cx) {
  const half = Math.max(cx - b.x, b.x + b.w - cx);
  return { ...b, x: cx - half, w: 2 * half };
}

export class TreeView {
  /** `data({ g, S, hl, pos })` draws the storage (drawArray, or the matrix) in its own area under the tree,
      from (0, 0), and returns { w }, the width it always takes. */
  constructor(stage, { objects = false, data = null } = {}) {
    this.objects = objects;
    this.data = data;
    stage.innerHTML = '<div class="treescroll"></div><div class="floor"></div><div class="output" role="status" aria-label="Output"><span class="outlbl">Output:</span><span class="outvals"></span></div>'
      + (data ? '<div class="treedata"></div>' : '');
    this.note = stage.querySelector('.floor');
    this.out = stage.querySelector('.outvals');
    this.box = stage.querySelector('.output');
    this.scroller = stage.querySelector('.treescroll');
    this.stage = new SvgStage(this.scroller, { minScale: MIN_SCALE });
    if (data) this.dataStage = new SvgStage(stage.querySelector('.treedata'), { maxScale: 1 });
    this.prev = null;
  }

  build() { this.stage.clear(); if (this.dataStage) this.dataStage.clear(); this.prev = null; }

  /** Where each node in the tree sits: id -> { idx, depth, x, y }. The top row is kept free for a node still being built. */
  layout(S) {
    const pos = new Map();
    const slot = this.objects ? O_NODE + 20 : SLOT_W, row = this.objects ? O_ROW : ROW_Y;     // (node objects: a gap between neighbours)
    const has = (id) => id !== null && id !== undefined && !!S.nodes[id];
    // Lay out a subtree with its root at x = 0. Returns each node's x, and the leftmost and rightmost x on
    // each level below (the contours), which is all that is needed to fit two subtrees side by side.
    const place = (id) => {
      const n = S.nodes[id];
      const L = has(n.left) ? place(n.left) : null, R = has(n.right) ? place(n.right) : null;
      let dl = 0, dr = 0;
      if (L && R) {
        let sep = slot;
        for (let d = 0; d < Math.min(L.lo.length, R.lo.length); d++) sep = Math.max(sep, L.hi[d] - R.lo[d] + slot);
        dl = -sep / 2; dr = sep / 2;
      } else if (L) dl = -slot / 2;
      else if (R) dr = slot / 2;
      const xs = new Map([[id, 0]]), lo = [0], hi = [0];
      for (const [T, dx] of [[L, dl], [R, dr]]) {
        if (!T) continue;
        for (const [k, x] of T.xs) xs.set(k, x + dx);
        T.lo.forEach((v, d) => { lo[d + 1] = Math.min(lo[d + 1] ?? Infinity, v + dx); });
        T.hi.forEach((v, d) => { hi[d + 1] = Math.max(hi[d + 1] ?? -Infinity, v + dx); });
      }
      return { xs, lo, hi };
    };
    if (!has(S.root)) return pos;
    const { xs, lo } = place(S.root);
    const shift = slot / 2 - Math.min(...lo);           // the leftmost node half a slot in from 0
    const walk = (id, idx, depth) => {
      if (!has(id)) return;
      pos.set(id, { idx, depth, x: xs.get(id) + shift, y: (this.objects ? depth : depth + 1) * row });
      walk(S.nodes[id].left, 2 * idx + 1, depth + 1);
      walk(S.nodes[id].right, 2 * idx + 2, depth + 1);
    };
    walk(S.root, 0, 0);
    return pos;
  }

  /** When the drawing is wider than the area (at its smallest scale), keep the root in view: centre it the
      first time the drawing needs scrolling, and again whenever its width changes. */
  keepRootInView() {
    const sc = this.scroller;
    const w = sc.scrollWidth;
    if (w === this.scrolledFor) return;
    this.scrolledFor = w;
    sc.scrollLeft = (w - sc.clientWidth) / 2;            // the root is pinned to the middle of the drawing
  }

  /** The tree as linked node objects: left pointer, data, right pointer, and a root pointer above. */
  renderObjects(S, hl, opts) {
    const g = this.stage;
    g.clear();
    const pos = this.layout(S);
    const levels = Math.max(1, ...[...pos.values()].map((p) => p.depth + 1));
    const nodes = new Map();
    const arrows = new Map();
    const rootX = S.root !== null && pos.get(S.root) ? pos.get(S.root).x : 3 * O_SLOT, rootY = -(O_H / 2 + O_ROOT_GAP);

    // the root pointer, above the root node (or crossed out when the tree is empty)
    const rp = g.group('tailptr');
    const radd = (el) => { rp.appendChild(el); return el; };
    radd(g.text(rootX, rootY - O_H / 2 - 14, 'root', 'lbl'));
    radd(g.rect(rootX - 22, rootY - O_H / 2, 44, O_H, 'cell ptrcell'));
    if (S.root === null) radd(g.line(rootX - 16, rootY + O_H / 2 - 6, rootX + 16, rootY - O_H / 2 + 6, 'nullmark'));
    else {
      radd(g.rect(rootX - 4, rootY - 4, 8, 8, 'dot'));
      const a = { x1: rootX, y1: rootY, x2: rootX, y2: -O_H / 2 - 2 };
      arrows.set('root', { ...a, el: g.arrow(a.x1, a.y1, a.x2, a.y2, 'ptr') });
    }
    nodes.set('root', { el: rp, x: rootX, y: rootY });

    // a node that has been made but not linked in yet waits in the top left corner
    const place = new Map(pos);
    if (S.fresh !== null && S.nodes[S.fresh] && !pos.has(S.fresh)) place.set(S.fresh, { x: rootX - O_NODE / 2 - 50, y: rootY, loose: true });

    for (const [id, p] of place) {
      const n = S.nodes[id];
      const grp = g.group('tnode' + (p.loose ? ' fresh' : '') + (S.visited.includes(id) ? ' visited' : '') + (hl === id ? ' hl' : ''));
      const add = (el) => { grp.appendChild(el); return el; };
      const x0 = p.x - O_NODE / 2, y0 = p.y - O_H / 2;
      add(g.rect(x0, y0, O_PTR, O_H, 'cell next'));
      add(g.rect(x0 + O_PTR, y0, O_DATA, O_H, 'cell data'));
      add(g.rect(x0 + O_PTR + O_DATA, y0, O_PTR, O_H, 'cell next'));
      if (n.data !== undefined) add(g.text(p.x, p.y, n.data, 'val'));
      for (const side of ['left', 'right']) {
        const cx = side === 'left' ? x0 + O_PTR / 2 : x0 + O_PTR + O_DATA + O_PTR / 2;
        const child = n[side];
        if (child === undefined) continue;                       // the constructor has not set it yet
        if (child === null) { add(g.line(cx - 6, p.y + O_H / 2 - 7, cx + 6, p.y - O_H / 2 + 7, 'nullmark')); continue; }
        add(g.rect(cx - 4, p.y - 4, 8, 8, 'dot'));
        const c = pos.get(child);
        if (c) {
          const a = { x1: cx, y1: p.y, x2: c.x, y2: c.y - O_H / 2 - 2 };
          arrows.set('e' + child, { ...a, el: g.arrow(a.x1, a.y1, a.x2, a.y2, 'ptr') });
        }
      }
      nodes.set(id, { el: grp, x: p.x, y: p.y });
    }

    const from = g.settled;
    const fitted = centred(g.fit({ defer: true, align: 'start' }), rootX);
    const minW = 7 * O_SLOT, minH = Math.max(3, levels - 1) * O_ROW + O_H + O_ROOT_GAP + 60;
    const box = fitted.w >= minW ? { ...fitted, h: Math.max(minH, fitted.h) } : { ...fitted, x: rootX - minW / 2, w: minW, h: Math.max(minH, fitted.h) };
    g.settled = box;
    const prev = this.prev;
    this.prev = SvgStage.snapshot(nodes, arrows);
    this.finish(S, opts, { nodes, arrows, prev, from, box });
  }

  /** The note and the output area, then the move to the new drawing (animated when asked). */
  finish(S, opts, { nodes, arrows, prev, from, box }) {
    const g = this.stage;
    this.note.textContent = S.root === null ? 'root is empty (no nodes)' : '';
    this.box.classList.toggle('empty', S.output.length === 0);
    this.out.replaceChildren(...S.output.map((v, i) => {
      const e = document.createElement('span');
      e.className = 'outval' + (i === S.output.length - 1 ? ' latest' : '');
      e.textContent = v;
      return e;
    }));
    if (!opts.animate || !prev || !from) { g.setView(box); this.keepRootInView(); return; }
    g.morph({ nodes, arrows, prev, from, box, ms: opts.animate });
    this.keepRootInView();
  }

  /** Widen or heighten a viewBox to the tree area's fixed shape, so the area keeps its size on the page and a
      big tree is drawn smaller instead. The root is pinned to the middle of the area; the top stays where it is. */
  fixedShape(b, cx) {
    const ratio = TREE_H / TREE_W;
    let w = Math.max(TREE_W, centred(b, cx).w), h = Math.max(TREE_H, b.y + b.h - TREE_Y);
    if (h / w > ratio) w = h / ratio; else h = w * ratio;
    return { x: cx - w / 2, y: TREE_Y, w, h };
  }

  render(S, convention, hl, opts = {}) {
    if (this.objects) return this.renderObjects(S, hl, opts);
    const g = this.stage;
    g.clear();
    const pos = this.layout(S);
    const levels = Math.max(1, ...[...pos.values()].map((p) => p.depth + 1));

    const nodes = new Map();
    const edges = new Map();

    // edges first, so that nodes are drawn over their ends
    for (const [id, p] of pos) {
      for (const side of ['left', 'right']) {
        const child = S.nodes[id][side];
        const c = child === null || child === undefined ? null : pos.get(child);
        if (!c) continue;
        const dx = c.x - p.x, dy = c.y - p.y, len = Math.hypot(dx, dy);
        const e = { x1: p.x + (dx / len) * R, y1: p.y + (dy / len) * R, x2: c.x - (dx / len) * R, y2: c.y - (dy / len) * R };
        edges.set('e' + child, { ...e, el: g.line(e.x1, e.y1, e.x2, e.y2, 'edge') });
      }
    }

    // a node that has been made but not linked in yet waits in the top left corner
    const place = new Map(pos);
    if (S.fresh !== null && S.nodes[S.fresh] && !pos.has(S.fresh)) place.set(S.fresh, { x: (pos.has(S.root) ? pos.get(S.root).x : 3 * SLOT_W) - 2 * R - 24, y: 0, loose: true });

    for (const [id, p] of place) {
      const n = S.nodes[id];
      const cls = 'tnode' + (p.loose ? ' fresh' : '') + (S.visited.includes(id) ? ' visited' : '') + (hl === id ? ' hl' : '');
      const grp = g.group(cls);
      const c = g.rect(p.x - R, p.y - R, 2 * R, 2 * R, 'tcircle');
      c.setAttribute('rx', R);
      grp.appendChild(c);
      if (n.data !== undefined) grp.appendChild(g.text(p.x, p.y, n.data, 'val'));
      nodes.set(id, { el: grp, x: p.x, y: p.y });
    }

    // the storage, in its own area: drawn afresh each time (its cells never move, so there is nothing to animate)
    if (this.data) {
      const d = this.dataStage;
      d.clear();
      const { w } = this.data({ g: d, S, hl, pos });
      const e = d.extent || { y1: 0, y2: 0 };
      d.setView({ x: -d.padding, y: e.y1 - d.padding, w: w + 2 * d.padding, h: e.y2 - e.y1 + 2 * d.padding });
    }

    const from = g.settled;
    const fitted = g.fit({ defer: true, align: 'start' });
    const cx = pos.has(S.root) ? pos.get(S.root).x : fitted.x + fitted.w / 2;     // the root sits in the middle
    const box = this.fixedShape(fitted, cx);
    g.settled = box;                          // the next animation starts from here
    const prev = this.prev;
    this.prev = SvgStage.snapshot(nodes, edges);
    this.finish(S, opts, { nodes, arrows: edges, prev, from, box });
  }
}
