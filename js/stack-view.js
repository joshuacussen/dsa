/* Draws the stack as a column of array slots. It knows nothing about how operations work:
   the convention supplies slot(S, i) -> { kind, text }, where kind is one of
   'live', 'pending', 'ghost' or 'empty'.

   A view builds its own markup inside the stage element and offers build(size) and
   render(S, convention, hl). */

export class StackView {
  constructor(stage) {
    stage.innerHTML = '<div class="ceiling"></div><div class="stack"></div><div class="floor"></div><p class="legend"></p>';
    this.els = {
      ceiling: stage.querySelector('.ceiling'),
      stack: stage.querySelector('.stack'),
      floor: stage.querySelector('.floor'),
      legend: stage.querySelector('.legend')
    };
    this.slots = [];
    this.prevLive = [];
  }

  build(size) {
    const root = this.els.stack;
    root.innerHTML = '';
    this.slots = [];
    for (let i = 0; i < size; i++) {
      const row = document.createElement('div');
      row.className = 'slot';
      const idx = document.createElement('span');
      idx.className = 'idx';
      idx.textContent = i;
      const box = document.createElement('div');
      box.className = 'box empty';
      const ptr = document.createElement('span');
      ptr.className = 'ptr';
      row.append(idx, box, ptr);
      root.appendChild(row);
      this.slots.push({ box, ptr });
    }
    this.prevLive = new Array(size).fill(false);
  }

  render(S, convention, hl) {
    let ghosts = false;
    const live = [];
    for (let i = 0; i < S.size; i++) {
      const { box, ptr } = this.slots[i];
      const info = convention.slot(S, i);
      if (info.kind === 'ghost') ghosts = true;
      box.className = 'box ' + info.kind + (hl === i ? ' hl' : '');
      box.textContent = info.text;
      ptr.textContent = i === S.top ? '◀ top' : '';
      const isLive = info.kind === 'live';
      if (isLive && !this.prevLive[i]) box.classList.add('enter');
      live.push(isLive);
    }
    this.prevLive = live;

    this.els.floor.textContent = S.top < 0 ? `▲ top = ${S.top} (empty)` : '';
    this.els.ceiling.textContent = S.top >= S.size ? `▼ top = ${S.top} (full, past the last slot)` : '';
    this.els.legend.textContent = ghosts
      ? 'Faded values are stale: still in the array, but not part of the stack.'
      : '';
  }
}
