/* Draws a linked list held in an array with a free list (see structures/linked-list-array.js).

   Above: the slots as boxes and arrows, on three rows. The top row is the list itself, from start; the bottom
   row is the free list, from free (slots whose data is left over from before are faded); a slot on neither (on
   its way from one to the other during an operation) waits on the middle row, at S.place. Each box shows
   its index above it, its data, and its pointer as a number, with an arrow to the slot it points to.

   Below, in its own area that never moves or rescales: the two arrays as OCR draws them, a column per index,
   with start and free marked under their columns.

   Same interface as the other views: build(size) and render(S, convention, hl, opts); hl is a slot index. */

import { SvgStage } from './svg-stage.js';
import { chainFrom } from './structures/linked-list-array.js';

const DATA_W = 64, PTR_W = 44, NODE_W = DATA_W + PTR_W, H = 44, GAP = 44, ROW = 100, HEAD_W = 52;
const CW = 64, CH = 40, LBL_W = 96;          // the table: column width, cell height, row labels

export class ArrayListView {
  constructor(stage) {
    stage.innerHTML = '<div class="hscroll"></div><div class="floor"></div>'
      + '<div class="output empty" role="status" aria-label="Output"><span class="outlbl">Output:</span><span class="outvals"></span></div>'
      + '<div class="treedata"></div>';
    this.note = stage.querySelector('.floor');
    this.box = stage.querySelector('.output');
    this.out = stage.querySelector('.outvals');
    this.scroller = stage.querySelector('.hscroll');
    this.stage = new SvgStage(this.scroller, { minScale: 0.8 });
    this.table = new SvgStage(stage.querySelector('.treedata'), { maxScale: 1 });
    this.prev = null;
  }

  build() { this.stage.clear(); this.table.clear(); this.prev = null; }

  render(S, convention, hl, opts = {}) {
    this.drawTable(S, hl);
    const g = this.stage;
    g.clear();

    const list = chainFrom(S, S.start), free = chainFrom(S, S.free);
    const x0 = HEAD_W + GAP, step = NODE_W + GAP;
    const pos = new Map();
    list.forEach((i, k) => pos.set(i, { x: x0 + k * step, y: 0 }));
    free.forEach((i, k) => pos.set(i, { x: x0 + k * step, y: 2 * ROW }));
    let k = 0;
    for (let i = 0; i < S.size; i++) {
      if (pos.has(i)) continue;
      const at = S.place && S.place[i] !== undefined ? S.place[i] : k++;
      pos.set(i, { x: x0 + at * step, y: ROW });
    }

    const nodes = new Map(), arrows = new Map();
    const inList = new Set(list);
    // an arrow from (x1, y1) to slot t: along the row to its left edge, or up or down to its middle
    const arrowTo = (key, x1, y1, t) => {
      const p = pos.get(t);
      const a = p.y === y1 - H / 2 ? { x1, y1, x2: p.x - 2, y2: p.y + H / 2 }
        : p.y < y1 ? { x1, y1, x2: p.x + NODE_W / 2, y2: p.y + H + 2 } : { x1, y1, x2: p.x + NODE_W / 2, y2: p.y - 2 };
      arrows.set(key, { ...a, el: g.arrow(a.x1, a.y1, a.x2, a.y2, 'ptr') });
    };

    // the start and free pointers, at the left of their rows
    for (const [name, y, v] of [['start', 0, S.start], ['free', 2 * ROW, S.free]]) {
      g.text(HEAD_W / 2, y - 16, name, 'lbl');
      g.rect(0, y, HEAD_W, H, 'cell ptrcell');
      g.text(HEAD_W / 2, y + H / 2, v, 'val');
      if (v !== -1) arrowTo(name, HEAD_W, y + H / 2, v);
    }

    for (let i = 0; i < S.size; i++) {
      const { x, y } = pos.get(i);
      const off = !inList.has(i);
      const grp = g.group('node' + (y === 2 * ROW ? ' freeslot' : '') + (y === ROW ? ' fresh' : '') + (hl === i ? ' hl' : ''));
      const add = (el) => { grp.appendChild(el); return el; };
      add(g.text(x + NODE_W / 2, y - 14, `[${i}]`, 'idx'));
      add(g.rect(x, y, DATA_W, H, 'cell data'));
      add(g.rect(x + DATA_W, y, PTR_W, H, 'cell next'));
      if (S.data[i] !== null) add(g.text(x + DATA_W / 2, y + H / 2, S.data[i], 'val' + (off && y === 2 * ROW ? ' stale' : '')));
      add(g.text(x + DATA_W + PTR_W / 2, y + H / 2, S.pointer[i], 'val ptrnum'));
      if (S.pointer[i] !== -1) arrowTo('n' + i, x + NODE_W, y + H / 2, S.pointer[i]);
      nodes.set(i, { el: grp, x, y });
    }

    const from = g.settled;
    const box = g.fit({ minWidth: x0 + S.size * step, minHeight: 2 * ROW + H + 40, defer: true, align: 'start' });
    const prev = this.prev;
    this.prev = SvgStage.snapshot(nodes, arrows);
    this.note.textContent = S.start === -1 ? 'start = -1 (empty list)' : '';
    const out = S.output || [];
    this.box.classList.toggle('empty', out.length === 0);
    this.out.replaceChildren(...out.map((v, n) => {
      const e = document.createElement('span');
      e.className = 'outval' + (n === out.length - 1 ? ' latest' : '');
      e.textContent = v;
      return e;
    }));

    if (!opts.animate || !prev || !from) g.setView(box);
    else g.morph({ nodes, arrows, prev, from, box, ms: opts.animate });
  }

  /** The two arrays, a column per index, with start and free under their columns. */
  drawTable(S, hl) {
    const t = this.table;
    t.clear();
    const free = new Set(chainFrom(S, S.free));
    t.text(LBL_W - 12, 6, 'index', 'idx rowlbl');
    t.text(LBL_W - 12, 20 + CH / 2, 'data', 'lbl rowlbl');
    t.text(LBL_W - 12, 26 + CH * 1.5, 'pointer', 'lbl rowlbl');
    for (let i = 0; i < S.size; i++) {
      const x = LBL_W + i * CW;
      const grp = t.group('tcell' + (free.has(i) ? ' empty' : '') + (hl === i ? ' hl' : ''));
      grp.appendChild(t.text(x + CW / 2, 6, i, 'idx'));
      grp.appendChild(t.rect(x + 2, 20, CW - 4, CH, 'cellbox'));
      grp.appendChild(t.rect(x + 2, 26 + CH, CW - 4, CH, 'cellbox'));
      if (S.data[i] !== null) grp.appendChild(t.text(x + CW / 2, 20 + CH / 2, S.data[i], 'val' + (free.has(i) ? ' stale' : '')));
      grp.appendChild(t.text(x + CW / 2, 26 + CH * 1.5, S.pointer[i], 'val'));
    }
    // start and free, under their columns (or at the left when they are -1)
    const y = 26 + 2 * CH + 22;
    const tag = (name, v, dy) => {
      const x = v === -1 ? LBL_W - 40 : LBL_W + v * CW + CW / 2;
      t.text(x, y + dy, v === -1 ? `${name} = -1` : `▲ ${name}`, 'lbl');
    };
    tag('start', S.start, 0);
    tag('free', S.free, S.start === S.free || (S.start === -1 && S.free === -1) ? 20 : 0);
    t.grow(0, 0, LBL_W + S.size * CW, y + 30);
    t.setView({ x: -40, y: -14, w: LBL_W + 8 * CW + 60, h: y + 56 });
  }
}
