/* Draws a binary tree in an SVG stage, with the same tree as an array underneath.

   Every position in the tree has a fixed place (the root in the middle, each level halving the
   space), so inserting a node never moves the others. The array under it uses the usual numbering:
   the root is index 0 and the node at index i has its children at 2i+1 and 2i+2.

   It knows the shape of the state (S.root, S.nodes, S.fresh, S.visited, S.output) but nothing about
   how operations work. Same interface as the other views: build(size) and render(S, convention, hl,
   opts), where hl is the id of a node to highlight. */

import { SvgStage } from './svg-stage.js';

const SLOT_W = 56, W = 16 * SLOT_W, ROW_Y = 72, R = 21, CELL_H = 34, PER_ROW = 16;

export class TreeView {
  constructor(stage) {
    stage.innerHTML = '<div class="floor"></div><div class="output" role="status" aria-label="Output"><span class="outlbl">Output</span><span class="outvals"></span></div>';
    this.note = stage.querySelector('.floor');
    this.out = stage.querySelector('.outvals');
    this.stage = new SvgStage(stage);
    stage.insertBefore(this.stage.svg, this.note);
    this.prev = null;
  }

  build() { this.stage.clear(); this.prev = null; }

  /** Where each node in the tree sits: id -> { idx, depth, x, y }. */
  layout(S) {
    const pos = new Map();
    const walk = (id, idx, depth) => {
      if (id === null || !S.nodes[id]) return;
      const across = idx - (2 ** depth - 1);
      pos.set(id, { idx, depth, x: (across + 0.5) * (W / 2 ** depth), y: depth * ROW_Y });
      walk(S.nodes[id].left, 2 * idx + 1, depth + 1);
      walk(S.nodes[id].right, 2 * idx + 2, depth + 1);
    };
    walk(S.root, 0, 0);
    return pos;
  }

  render(S, convention, hl, opts = {}) {
    const g = this.stage;
    g.clear();
    const pos = this.layout(S);
    const levels = Math.max(3, ...[...pos.values()].map((p) => p.depth + 1));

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
    if (S.fresh !== null && S.nodes[S.fresh] && !pos.has(S.fresh)) place.set(S.fresh, { x: 28, y: 0, loose: true });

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

    // the same tree as an array
    const count = 2 ** levels - 1;
    const byIdx = new Map([...pos].map(([id, p]) => [p.idx, id]));
    const top = (levels - 1) * ROW_Y + R + 34;
    for (let i = 0; i < count; i++) {
      const x = (i % PER_ROW) * SLOT_W, y = top + Math.floor(i / PER_ROW) * (CELL_H + 22);
      const id = byIdx.get(i);
      const grp = g.group('tcell' + (id !== undefined && hl === id || S.hlSlot === i ? ' hl' : '') + (id === undefined ? ' empty' : ''));
      const r = g.rect(x + 2, y + 14, SLOT_W - 4, CELL_H, 'cellbox');
      grp.appendChild(r);
      grp.appendChild(g.text(x + SLOT_W / 2, y + 6, i, 'idx'));
      if (id !== undefined) grp.appendChild(g.text(x + SLOT_W / 2, y + 14 + CELL_H / 2, S.nodes[id].data, 'val'));
      nodes.set('c' + i, { el: grp, x, y });
    }

    const from = g.settled;
    const box = g.fit({ minWidth: W + 40, minHeight: 3 * ROW_Y + 120, defer: true, align: 'start' });
    const prev = this.prev;
    this.prev = SvgStage.snapshot(nodes, edges);
    this.note.textContent = S.root === null ? 'root is empty (no nodes)' : '';
    // what the traversal has printed so far, one chip per value (the newest is marked)
    this.out.replaceChildren(...S.output.map((v, i) => {
      const e = document.createElement('span');
      e.className = 'outval' + (i === S.output.length - 1 ? ' latest' : '');
      e.textContent = v;
      return e;
    }));

    if (!opts.animate || !prev || !from) { g.setView(box); return; }
    g.morph({ nodes, arrows: edges, prev, from, box, ms: opts.animate });
  }
}
