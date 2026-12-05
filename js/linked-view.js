/* Draws a linked list (a linked stack, queue or list) in an SVG stage: a head pointer, then the nodes it
   leads to, each with a data cell and a next cell, and, for a queue (opts.tail), a tail pointer
   above the last node. Nodes that are not reachable from head (a node being built during
   a push, or one just popped) sit on a second row, faded once they have been unlinked; S.place, when the
   state has it, says where along the list such a node sits (2.5 is under the gap after the third node).
   opts.output adds an output area for what an operation printed (S.output).

   It knows the shape of the state (S.head, S.tail, S.nodes, S.fresh) but nothing about how operations
   work. Same interface as the other views: build(size) and render(S, convention, hl), where
   hl is the id of a node to highlight. */

import { SvgStage } from './svg-stage.js';

const NODE_W = 100, DATA_W = 64, H = 44, GAP = 52, ROW = 96, HEAD_W = 44, TAIL_Y = -(H + 46);

export class LinkedView {
  constructor(stage, { tail = false, output = false } = {}) {
    this.tail = tail;
    stage.innerHTML = '<div class="hscroll"></div><div class="floor"></div>' +
      (output ? '<div class="output empty" role="status" aria-label="Output"><span class="outlbl">Output:</span><span class="outvals"></span></div>' : '');
    this.note = stage.querySelector('.floor');
    this.box = stage.querySelector('.output');
    this.out = stage.querySelector('.outvals');
    // never drawn below 80% of full size: a long list scrolls sideways instead (head stays at the left)
    this.scroller = stage.querySelector('.hscroll');
    this.stage = new SvgStage(this.scroller, { minScale: 0.8 });
    this.prev = null;           // where things were drawn last time, to animate from
  }

  build() { this.stage.clear(); this.prev = null; }

  /** opts.animate is a duration in milliseconds: move what changed from where it was to where it is now. */
  render(S, convention, hl, opts = {}) {
    const g = this.stage;
    g.clear();

    // The nodes in the list, by following the links from head.
    const chain = [];
    for (let id = S.head; id !== null && S.nodes[id]; id = S.nodes[id].next) chain.push(id);
    const loose = Object.keys(S.nodes).map(Number).filter((id) => !chain.includes(id));

    const x0 = HEAD_W + GAP;
    const pos = new Map();
    chain.forEach((id, i) => pos.set(id, { x: x0 + i * (NODE_W + GAP), y: 0 }));
    // A node not in the list sits on a second row. In a queue a new node waits just past the back,
    // where it will join; anything else (a node that has left) sits under the front.
    loose.forEach((id, i) => {
      const at = S.place && S.place[id] !== undefined ? S.place[id] : this.tail && S.fresh === id ? chain.length : i;
      pos.set(id, { x: x0 + at * (NODE_W + GAP), y: ROW });
    });

    const nodes = new Map();      // id -> { el, x, y }       what to move, and where it ends up
    const arrows = new Map();     // key -> { el, x1, y1, x2, y2 }

    // head pointer
    g.text(HEAD_W / 2, -18, 'head', 'lbl');
    g.rect(0, 0, HEAD_W, H, 'cell ptrcell');
    if (S.head === null) g.line(6, H - 6, HEAD_W - 6, 6, 'nullmark');
    else {
      const p = pos.get(S.head);
      g.rect(HEAD_W / 2 - 4, H / 2 - 4, 8, 8, 'dot');
      const a = { x1: HEAD_W / 2, y1: H / 2, x2: p.x - 2, y2: p.y + H / 2 };
      arrows.set('head', { ...a, el: g.arrow(a.x1, a.y1, a.x2, a.y2, 'ptr') });
    }

    // tail pointer (queues): a cell above the last node, or above the first slot when there is none
    if (this.tail) {
      const target = S.tail === null ? null : pos.get(S.tail);
      const tx = (target ? target.x : x0) + (NODE_W - HEAD_W) / 2;
      const grp = g.group('tailptr');
      const add = (el) => { grp.appendChild(el); return el; };
      add(g.text(tx + HEAD_W / 2, TAIL_Y - 18, 'tail', 'lbl'));
      add(g.rect(tx, TAIL_Y, HEAD_W, H, 'cell ptrcell'));
      if (!target) add(g.line(tx + 6, TAIL_Y + H - 6, tx + HEAD_W - 6, TAIL_Y + 6, 'nullmark'));
      else {
        add(g.rect(tx + HEAD_W / 2 - 4, TAIL_Y + H / 2 - 4, 8, 8, 'dot'));
        const a = { x1: tx + HEAD_W / 2, y1: TAIL_Y + H / 2, x2: tx + HEAD_W / 2, y2: target.y - 2 };
        arrows.set('tail', { ...a, el: g.arrow(a.x1, a.y1, a.x2, a.y2, 'ptr') });
      }
      nodes.set('tail', { el: grp, x: tx, y: TAIL_Y });
    }

    for (const id of [...chain, ...loose]) {
      const n = S.nodes[id];
      const { x, y } = pos.get(id);
      const isLoose = !chain.includes(id);
      const grp = g.group('node' + (isLoose && S.fresh !== id ? ' ghost' : '') + (isLoose && S.fresh === id ? ' fresh' : '') + (hl === id ? ' hl' : ''));
      const add = (el) => { grp.appendChild(el); return el; };
      add(g.rect(x, y, DATA_W, H, 'cell data'));
      add(g.rect(x + DATA_W, y, NODE_W - DATA_W, H, 'cell next'));
      if (n.data !== undefined) add(g.text(x + DATA_W / 2, y + H / 2, n.data, 'val'));
      const nx = x + DATA_W + (NODE_W - DATA_W) / 2;
      if (n.next === undefined) { /* the constructor has not set it yet */ }
      else if (n.next === null) add(g.line(x + DATA_W + 6, y + H - 6, x + NODE_W - 6, y + 6, 'nullmark'));
      else {
        add(g.rect(nx - 4, y + H / 2 - 4, 8, 8, 'dot'));
        const t = pos.get(n.next);
        if (t) {
          const a = t.y === y ? { x1: nx, y1: y + H / 2, x2: t.x - 2, y2: t.y + H / 2 }
            : t.y < y ? { x1: nx, y1: y + H / 2, x2: t.x + NODE_W / 2, y2: t.y + H + 2 }     // up to a node in the list
              : { x1: nx, y1: y + H / 2, x2: t.x + NODE_W / 2, y2: t.y - 2 };                 // down to a node waiting below
          arrows.set('n' + id, { ...a, el: g.arrow(a.x1, a.y1, a.x2, a.y2, 'ptr') });
        }
      }
      nodes.set(id, { el: grp, x, y });
    }

    const from = g.settled;      // where the view was heading last time (not a half-finished tween)
    const box = g.fit({ minWidth: 560, minHeight: ROW + H + 36, defer: true, align: 'start' });
    const prev = this.prev;
    this.prev = SvgStage.snapshot(nodes, arrows);
    this.note.textContent = S.head === null ? (this.tail ? 'head and tail are empty (no nodes)' : 'head is empty (no nodes)') : '';
    if (this.box) {
      const out = S.output || [];
      this.box.classList.toggle('empty', out.length === 0);
      this.out.replaceChildren(...out.map((v, i) => {
        const e = document.createElement('span');
        e.className = 'outval' + (i === out.length - 1 ? ' latest' : '');
        e.textContent = v;
        return e;
      }));
    }

    if (!opts.animate || !prev || !from) g.setView(box);
    else g.morph({ nodes, arrows, prev, from, box, ms: opts.animate });

    // In a list too long to show whole, keep the node being worked on in view (or one waiting below, or just removed).
    const focus = nodes.get(hl) ?? nodes.get(Number(Object.keys(S.place || {})[0])) ?? (S.fresh !== null ? nodes.get(S.fresh) : undefined);
    const sc = this.scroller;
    if (focus && sc.scrollWidth > sc.clientWidth) {
      const k = sc.scrollWidth / box.w;
      const left = (focus.x - box.x) * k, right = (focus.x + NODE_W - box.x) * k, pad = 40;
      if (left < sc.scrollLeft + pad || right > sc.scrollLeft + sc.clientWidth - pad) {
        sc.scrollTo({ left: Math.max(0, (left + right) / 2 - sc.clientWidth / 2), behavior: opts.animate ? 'smooth' : 'auto' });
      }
    }
  }
}
