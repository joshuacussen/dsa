/* Hash table views (see structures/hash-probing.js and hash-chaining.js).

   HashView (linear probing): one row of slots, each with its index above it; a key, nothing, or the DELETED
   marker (hatched) in it. The slot being looked at is highlighted, with "index" marked under it.

   ChainView (chaining): the table as an array drawn down the side (one cell per index, touching), each cell holding
   a link (or nothing) to a chain of nodes that runs to the right, drawn like the linked lists. A node being added waits dashed just past the end of its chain; a node
   just deleted stays faded where it was, with the link that skips it drawn over it, until the next operation.

   Same interface as the other views: build(size) and render(S, convention, hl, opts). */

import { SvgStage } from './svg-stage.js';
import { DELETED } from './structures/hash-probing.js';

const SW = 80, SH = 56;                       // a probing slot

export class HashView {
  constructor(stage) {
    stage.innerHTML = '<div class="hscroll"></div>';
    this.stage = new SvgStage(stage.querySelector('.hscroll'), { maxScale: 1.25, minScale: 0.8 });
  }

  build() { this.stage.clear(); }

  render(S, convention, hl) {
    const g = this.stage;
    g.clear();
    for (let i = 0; i < S.size; i++) {
      const x = i * SW, v = S.table[i];
      const grp = g.group('tcell hslot' + (v === null ? ' empty' : v === DELETED ? ' deleted' : '') + (hl === i ? ' hl' : ''));
      grp.appendChild(g.text(x + SW / 2, -16, i, 'idx'));
      grp.appendChild(g.rect(x + 3, 0, SW - 6, SH, 'cellbox'));
      if (v === DELETED) grp.appendChild(g.text(x + SW / 2, SH / 2, 'DELETED', 'delmark'));
      else if (v !== null) grp.appendChild(g.text(x + SW / 2, SH / 2, v, 'val'));
    }
    if (hl !== undefined && hl !== null) g.text(hl * SW + SW / 2, SH + 22, '▲ index', 'lbl');
    else g.grow(0, SH, 1, SH + 30);
    // always room for eight slots, so the cells are the same size whatever the table's size
    g.setView({ x: -20, y: -40, w: 8 * SW + 40, h: SH + 84 });
  }
}

const DATA_W = 64, NEXT_W = 36, NODE_W = DATA_W + NEXT_W, H = 40, GAP = 40, ROW = 56, SLOT_W = 52, LBL = 36;
const OFF = (ROW - H) / 2;                    // a node sits in the middle of its array cell's row

export class ChainView {
  constructor(stage) {
    stage.innerHTML = '<div class="hscroll"></div>';
    this.scroller = stage.querySelector('.hscroll');
    this.stage = new SvgStage(this.scroller, { minScale: 0.8 });
    this.prev = null;
  }

  build() { this.stage.clear(); this.prev = null; }

  render(S, convention, hl, opts = {}) {
    const g = this.stage;
    g.clear();
    const x0 = LBL + SLOT_W + GAP, step = NODE_W + GAP;
    const pos = new Map();
    let widest = 0;
    for (let i = 0; i < S.size; i++) {
      const chain = [];
      for (let id = S.table[i]; id !== null && S.nodes[id] && chain.length < 50; id = S.nodes[id].next) chain.push(id);
      // a node off the chain (waiting to be added, or just deleted) sits at its place in the row
      const loose = Object.entries(S.place || {}).filter(([, p]) => p.slot === i).map(([id, p]) => [Number(id), p.at]);
      const shift = (k) => loose.filter(([, at]) => at <= k).length;
      chain.forEach((id, k) => pos.set(id, { x: x0 + (k + shift(k)) * step, y: i * ROW + OFF }));
      for (const [id, at] of loose) if (S.nodes[id]) pos.set(id, { x: x0 + at * step, y: i * ROW + OFF });
      widest = Math.max(widest, chain.length + loose.length);
    }
    for (const [id, p] of Object.entries(S.place || {})) if (p.slot === null && S.nodes[id]) pos.set(Number(id), { x: x0 + widest * step, y: OFF });

    const nodes = new Map(), arrows = new Map();
    const hlSlot = hl && typeof hl === 'object' ? hl.slot : undefined, hlNode = hl && typeof hl === 'object' ? hl.node : undefined;
    const arrowTo = (key, x1, y1, id) => {
      const p = pos.get(id);
      if (!p) return;
      const a = { x1, y1, x2: p.x - 2, y2: p.y + H / 2 };
      arrows.set(key, { ...a, el: g.arrow(a.x1, a.y1, a.x2, a.y2, 'ptr') });
    };

    // the array: one cell per index, touching, with the highlighted cell drawn last so its border shows
    g.text(LBL + SLOT_W / 2, -14, 'table', 'lbl');
    const order = [...Array(S.size).keys()].sort((a, b) => (a === hlSlot) - (b === hlSlot));
    for (const i of order) {
      const y = i * ROW, mid = y + ROW / 2;
      g.text(LBL / 2, mid, i, 'idx');
      const sg = g.group('tcell achain' + (hlSlot === i ? ' hl' : ''));
      sg.appendChild(g.rect(LBL, y, SLOT_W, ROW, 'cellbox'));
      if (S.table[i] === null) sg.appendChild(g.line(LBL + 10, mid + 10, LBL + SLOT_W - 10, mid - 10, 'nullmark'));
      else { sg.appendChild(g.rect(LBL + SLOT_W / 2 - 4, mid - 4, 8, 8, 'dot')); arrowTo('s' + i, LBL + SLOT_W / 2, mid, S.table[i]); }
    }

    for (const [id, { x, y }] of pos) {
      const n = S.nodes[id];
      const loose = S.place && S.place[id] !== undefined;
      const grp = g.group('node' + (loose && S.fresh === id ? ' fresh' : loose ? ' ghost' : '') + (hlNode === id ? ' hl' : ''));
      const add = (el) => { grp.appendChild(el); return el; };
      add(g.rect(x, y, DATA_W, H, 'cell data'));
      add(g.rect(x + DATA_W, y, NEXT_W, H, 'cell next'));
      if (n.data !== undefined) add(g.text(x + DATA_W / 2, y + H / 2, n.data, 'val'));
      if (n.next === null) add(g.line(x + DATA_W + 6, y + H - 6, x + NODE_W - 6, y + 6, 'nullmark'));
      else if (n.next !== undefined) { add(g.rect(x + DATA_W + NEXT_W / 2 - 4, y + H / 2 - 4, 8, 8, 'dot')); }
      nodes.set(id, { el: grp, x, y });
    }
    // links between nodes, drawn after the nodes so that a link skipping a deleted node shows over it
    for (const [id, { x, y }] of pos) {
      const n = S.nodes[id];
      if (n.next !== null && n.next !== undefined) arrowTo('n' + id, x + DATA_W + NEXT_W / 2, y + H / 2, n.next);
    }

    const from = g.settled;
    const box = g.fit({ minWidth: x0 + Math.max(4, widest) * step, minHeight: 8 * ROW, defer: true, align: 'start' });
    const prev = this.prev;
    this.prev = SvgStage.snapshot(nodes, arrows);
    if (!opts.animate || !prev || !from) g.setView(box);
    else g.morph({ nodes, arrows, prev, from, box, ms: opts.animate });
  }
}
