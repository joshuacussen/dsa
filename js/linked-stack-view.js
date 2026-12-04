/* Draws a linked stack in an SVG stage: a head pointer, then the nodes it leads to, each with a
   data cell and a next cell. Nodes that are not reachable from head (a node being built during
   a push, or one just popped) sit on a second row, faded once they have been unlinked.

   It knows the shape of the state (S.head, S.nodes, S.fresh) but nothing about how operations
   work. Same interface as the other views: build(size) and render(S, convention, hl), where
   hl is the id of a node to highlight. */

import { SvgStage } from './svg-stage.js';

const NODE_W = 100, DATA_W = 64, H = 44, GAP = 52, ROW = 96, HEAD_W = 44;

export class LinkedStackView {
  constructor(stage) {
    stage.innerHTML = '<div class="floor"></div>';
    this.note = stage.querySelector('.floor');
    this.stage = new SvgStage(stage);
    stage.insertBefore(this.stage.svg, this.note);
  }

  build() { this.stage.clear(); }

  render(S, convention, hl) {
    const g = this.stage;
    g.clear();

    // The nodes in the list, by following the links from head.
    const chain = [];
    for (let id = S.head; id !== null && S.nodes[id]; id = S.nodes[id].next) chain.push(id);
    const loose = Object.keys(S.nodes).map(Number).filter((id) => !chain.includes(id));

    const x0 = HEAD_W + GAP;
    const pos = new Map();
    chain.forEach((id, i) => pos.set(id, { x: x0 + i * (NODE_W + GAP), y: 0 }));
    loose.forEach((id, i) => pos.set(id, { x: x0 + i * (NODE_W + GAP), y: ROW }));

    // head pointer
    g.text(HEAD_W / 2, -18, 'head', 'lbl');
    g.rect(0, 0, HEAD_W, H, 'cell ptrcell');
    if (S.head === null) g.line(6, H - 6, HEAD_W - 6, 6, 'nullmark');
    else {
      const p = pos.get(S.head);
      g.rect(HEAD_W / 2 - 4, H / 2 - 4, 8, 8, 'dot');
      g.arrow(HEAD_W / 2, H / 2, p.x - 2, p.y + H / 2, 'ptr');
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
          if (t.y === y) add(g.arrow(nx, y + H / 2, t.x - 2, t.y + H / 2, 'ptr'));
          else add(g.arrow(nx, y + H / 2, t.x + NODE_W / 2, t.y + H + 2, "ptr"));
        }
      }
    }
    g.fit({ minWidth: 560, minHeight: loose.length ? 0 : H + 36 });
    this.note.textContent = S.head === null ? 'head is empty (no nodes)' : '';
  }
}
