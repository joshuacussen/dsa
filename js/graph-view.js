/* Draws a graph (see structures/graph.js): its vertices where the example puts them, its edges (with arrowheads
   when it is directed), visited vertices filled in, the vertex being worked on highlighted, and the edge being
   followed drawn thicker. Under a rule, in its own area that never moves: the adjacency list (a row per vertex
   with its neighbours' numbers), the adjacency matrix, or the Vertex objects (each with its name, visited and its
   neighbours), with the part being read highlighted. Then the Output.

   hl is { node, edge?: [from, to], cell?: [row, column] }. */

import { SvgStage } from './svg-stage.js';

const R = 24;
const CELL = 40;

export class GraphView {
  constructor(stage, { mode = 'list' } = {}) {
    this.mode = mode;
    stage.innerHTML = '<div class="hscroll"></div>'
      + '<div class="output empty" role="status" aria-label="Output"><span class="outlbl">Output:</span><span class="outvals"></span></div>'
      + '<div class="treedata"></div>';
    this.box = stage.querySelector('.output');
    this.out = stage.querySelector('.outvals');
    this.stage = new SvgStage(stage.querySelector('.hscroll'), { minScale: 0.8 });
    this.data = new SvgStage(stage.querySelector('.treedata'), { maxScale: 1 });
  }

  build() { this.stage.clear(); this.data.clear(); }

  render(S, convention, hl) {
    const h = hl || {};
    const g = this.stage;
    g.clear();
    const same = (e, a, b) => e && ((e[0] === a && e[1] === b) || (!S.directed && e[0] === b && e[1] === a));
    for (const [a, b] of S.edges) {
      const [x1, y1] = S.pos[a], [x2, y2] = S.pos[b];
      const d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d;
      const cls = 'edge' + (same(h.edge, a, b) ? ' ehl' : '');
      if (S.directed) g.arrow(x1 + ux * R, y1 + uy * R, x2 - ux * (R + 3), y2 - uy * (R + 3), cls);
      else g.line(x1 + ux * R, y1 + uy * R, x2 - ux * R, y2 - uy * R, cls);
    }
    S.names.forEach((name, v) => {
      const [x, y] = S.pos[v];
      const grp = g.group('tnode gnode' + (S.visited[v] ? ' visited' : '') + (h.node === v ? ' hl' : ''));
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', R); c.setAttribute('class', 'tcircle');
      grp.appendChild(c);
      grp.appendChild(g.text(x, y, name, 'val'));
      if (this.mode !== 'objects') grp.appendChild(g.text(x + R + 6, y - R + 2, v, 'idx'));   // objects have no numbers
      g.grow(x - R, y - R, x + R + 14, y + R);
    });
    g.setView({ x: 40, y: 0, w: 580, h: 310 });

    const out = S.output || [];
    this.box.classList.toggle('empty', out.length === 0);
    this.out.replaceChildren(...out.map((v, i) => {
      const e = document.createElement('span');
      e.className = 'outval' + (i === out.length - 1 ? ' latest' : '');
      e.textContent = v;
      return e;
    }));
    if (this.mode === 'matrix') this.drawMatrix(S, h); else if (this.mode === 'objects') this.drawObjects(S, h); else this.drawList(S, h);
  }

  /** A row per vertex: its number, its name, then its neighbours' numbers in order. */
  drawList(S, h) {
    const t = this.data;
    t.clear();
    t.text(30, -16, 'graph', 'lbl');
    S.adj.forEach((ws, v) => {
      const y = v * (CELL + 6);
      const row = t.group('tcell' + (h.node === v ? ' hl' : ''));
      row.appendChild(t.text(14, y + CELL / 2, v, 'idx'));
      row.appendChild(t.text(46, y + CELL / 2, S.names[v], 'lbl'));
      ws.forEach((w, i) => {
        const x = 76 + i * CELL;
        const cell = t.group('tcell' + (h.edge && h.edge[0] === v && h.edge[1] === w ? ' hl' : ''));
        cell.appendChild(t.rect(x, y, CELL - 4, CELL, 'cellbox'));
        cell.appendChild(t.text(x + (CELL - 4) / 2, y + CELL / 2, w, 'val'));
      });
      if (!ws.length) t.text(76 + 20, y + CELL / 2, '[ ]', 'idx');
    });
    t.setView({ x: -10, y: -36, w: 76 + 6 * CELL + 30, h: 8 * (CELL + 6) + 40 });
  }

  /** A box per Vertex object: its name, its visited attribute and its list of neighbours (each a Vertex). */
  drawObjects(S, h) {
    const t = this.data;
    t.clear();
    const NW = 64, VW = 72, x0 = 60, nx = x0 + NW + VW + 16;
    t.text(x0 + NW / 2, -14, 'name', 'lbl');
    t.text(x0 + NW + VW / 2, -14, 'visited', 'lbl');
    t.text(nx + 40, -14, 'neighbours', 'lbl');
    S.names.forEach((name, v) => {
      const y = v * (CELL + 6);
      t.text(24, y + CELL / 2, name.toLowerCase(), 'idx');
      const row = t.group('tcell vobj' + (h.node === v ? ' hl' : ''));
      row.appendChild(t.rect(x0, y, NW, CELL, 'cellbox'));
      row.appendChild(t.text(x0 + NW / 2, y + CELL / 2, `"${name}"`, 'val'));
      const vis = t.group('tcell' + (S.visited[v] ? '' : ' empty') + (h.node === v ? ' hl' : ''));
      vis.appendChild(t.rect(x0 + NW, y, VW, CELL, 'cellbox'));
      vis.appendChild(t.text(x0 + NW + VW / 2, y + CELL / 2, S.visited[v] ? 'True' : 'False', 'val'));
      S.adj[v].forEach((w, i) => {
        const x = nx + i * CELL;
        const cell = t.group('tcell' + (h.edge && h.edge[0] === v && h.edge[1] === w ? ' hl' : ''));
        cell.appendChild(t.rect(x, y, CELL - 4, CELL, 'cellbox'));
        cell.appendChild(t.text(x + (CELL - 4) / 2, y + CELL / 2, S.names[w].toLowerCase(), 'val'));
      });
      if (!S.adj[v].length) t.text(nx + 20, y + CELL / 2, '[ ]', 'idx');
    });
    t.setView({ x: -10, y: -36, w: nx + 4 * CELL + 30, h: 8 * (CELL + 6) + 40 });
  }

  /** The matrix: names along the top and down the side, a 0 or 1 in each cell. */
  drawMatrix(S, h) {
    const t = this.data;
    t.clear();
    const n = S.names.length, x0 = 60, y0 = 30;
    S.names.forEach((name, i) => {
      t.text(x0 + i * CELL + CELL / 2, y0 - 16, `${i} ${name}`, 'mnum' + (h.cell && h.cell[1] === i ? ' one' : ''));
      t.text(x0 - 26, y0 + i * CELL + CELL / 2, `${i} ${name}`, 'mnum' + (h.node === i ? ' one' : ''));
    });
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        const on = S.matrix[a][b] === 1;
        const isHl = h.cell && h.cell[0] === a && h.cell[1] === b;
        t.rect(x0 + b * CELL, y0 + a * CELL, CELL, CELL, 'mcell' + (on ? ' one' : '') + (isHl ? ' hl' : ''));
        t.text(x0 + b * CELL + CELL / 2, y0 + a * CELL + CELL / 2, S.matrix[a][b], 'mnum' + (on ? ' one' : ''));
      }
    }
    t.setView({ x: -10, y: -6, w: x0 + 7 * CELL + 30, h: y0 + 7 * CELL + 20 });
  }
}
