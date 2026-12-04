/* A reusable SVG drawing area for structures too big or too branching for the HTML views
   (linked lists now, trees later).

   You draw in plain user units. fit() then sets the viewBox to the extent of what was drawn
   (never smaller than a minimum, so a short list is not blown up), and the SVG scales down to
   fit its container. Colours come from CSS classes, so dark mode works.

     const stage = new SvgStage(host);
     stage.clear();
     stage.rect(x, y, w, h, 'class names');
     stage.text(x, y, 'label', 'class names');
     stage.arrow(x1, y1, x2, y2, 'class names');
     stage.line(x1, y1, x2, y2, 'class names');
     const box = stage.fit({ minWidth: 520 });          (box = the new viewBox; pass defer: true to set it yourself)
     stage.tween(400, (t) => { ... }, onDone);          t runs 0 to 1 with easing; a new clear() cancels it      */

const NS = 'http://www.w3.org/2000/svg';
const make = (tag, attrs = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

export class SvgStage {
  constructor(host, { padding = 14, maxScale = 1.25 } = {}) {
    this.padding = padding;
    this.maxScale = maxScale;
    this.svg = make('svg', { class: 'svgstage', role: 'img' });
    this.svg.innerHTML = '<defs><marker id="arrowhead" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="arrowhead"/></marker></defs>';
    this.layer = make('g');
    this.svg.appendChild(this.layer);
    host.appendChild(this.svg);
    this.extent = null;
    this.view = null;        // the viewBox now showing: { x, y, w, h }
    this.settled = null;     // the viewBox the last fit() asked for (where a tween is heading, or has reached)
    this.raf = null;
  }

  clear() {
    this.cancel();
    this.layer.replaceChildren();
    this.extent = null;
  }

  /** Stop a running tween (its onDone is not called). */
  cancel() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  /** Call update(t) for t from 0 to 1 over `ms` milliseconds, with ease in and out. update(0) runs at once. */
  tween(ms, update, onDone) {
    this.cancel();
    update(0);
    const start = performance.now();
    const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
    const frame = (now) => {
      const t = Math.min(1, (now - start) / ms);
      update(ease(t));
      if (t < 1) this.raf = requestAnimationFrame(frame);
      else { this.raf = null; if (onDone) onDone(); }
    };
    this.raf = requestAnimationFrame(frame);
  }

  setView(b) {
    this.view = b;
    this.svg.setAttribute('viewBox', `${b.x} ${b.y} ${b.w} ${b.h}`);
    // The element's size follows the viewBox, so a tween scales the drawing smoothly
    // instead of the element jumping to its final shape while the contents are still moving.
    this.svg.style.maxWidth = `${Math.round(b.w * this.maxScale)}px`;
    this.svg.style.aspectRatio = `${b.w} / ${b.h}`;
  }

  grow(x1, y1, x2, y2) {
    const e = this.extent || (this.extent = { x1, y1, x2, y2 });
    e.x1 = Math.min(e.x1, x1); e.y1 = Math.min(e.y1, y1);
    e.x2 = Math.max(e.x2, x2); e.y2 = Math.max(e.y2, y2);
  }

  rect(x, y, w, h, cls = '') {
    this.grow(x, y, x + w, y + h);
    const e = make('rect', { x, y, width: w, height: h, rx: 6, class: cls });
    this.layer.appendChild(e);
    return e;
  }

  text(x, y, str, cls = '') {
    this.grow(x - 4 * String(str).length, y - 14, x + 4 * String(str).length, y + 4);
    const e = make('text', { x, y, class: cls, 'text-anchor': 'middle', 'dominant-baseline': 'central' });
    e.textContent = str;
    this.layer.appendChild(e);
    return e;
  }

  line(x1, y1, x2, y2, cls = '') {
    this.grow(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2));
    const e = make('line', { x1, y1, x2, y2, class: cls });
    this.layer.appendChild(e);
    return e;
  }

  arrow(x1, y1, x2, y2, cls = '') {
    const e = this.line(x1, y1, x2, y2, 'arrow ' + cls);
    e.setAttribute('marker-end', 'url(#arrowhead)');
    return e;
  }

  /** Group elements so that a class (such as "ghost") can apply to all of them. */
  group(cls = '') {
    const g = make('g', { class: cls });
    this.layer.appendChild(g);
    return g;
  }

  /** Make the viewBox match what was drawn, and cap how large it may be drawn. */
  fit({ minWidth = 0, minHeight = 0, defer = false, align = 'center' } = {}) {
    const e = this.extent || { x1: 0, y1: 0, x2: 0, y2: 0 };
    const p = this.padding;
    const w = Math.max(minWidth, e.x2 - e.x1 + 2 * p);
    const h = Math.max(minHeight, e.y2 - e.y1 + 2 * p);
    // 'start' keeps the left edge still as the drawing grows (nothing slides sideways); 'center' centres it
    const x = e.x1 - p - (align === 'center' ? (w - (e.x2 - e.x1 + 2 * p)) / 2 : 0);
    const box = { x, y: e.y1 - p, w, h };
    this.settled = box;
    if (!defer) this.setView(box);
    return box;
  }
}
