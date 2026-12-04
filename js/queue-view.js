/* Draws the circular queue as a row of array slots, with front and rear labelled underneath.
   A note says that the last slot wraps round to slot 0. Same interface as StackView. */

export class QueueView {
  constructor(stage) {
    stage.innerHTML = '<div class="queue"></div><div class="floor"></div><p class="wrap-note"></p><p class="legend"></p>';
    this.els = {
      queue: stage.querySelector('.queue'),
      floor: stage.querySelector('.floor'),
      note: stage.querySelector('.wrap-note'),
      legend: stage.querySelector('.legend')
    };
    this.slots = [];
    this.prevLive = [];
  }

  build(size) {
    const root = this.els.queue;
    root.innerHTML = '';
    root.style.gridTemplateColumns = `repeat(${size}, minmax(0, 1fr))`;
    this.slots = [];
    for (let i = 0; i < size; i++) {
      const cell = document.createElement('div');
      cell.className = 'qslot';
      const idx = document.createElement('span');
      idx.className = 'idx';
      idx.textContent = i;
      const box = document.createElement('div');
      box.className = 'box empty';
      const ptr = document.createElement('span');
      ptr.className = 'ptr';
      cell.append(idx, box, ptr);
      root.appendChild(cell);
      this.slots.push({ box, ptr });
    }
    this.prevLive = new Array(size).fill(false);
    this.els.note.textContent = `After slot ${size - 1} the queue wraps round to slot 0.`;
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
      const labels = [];
      if (i === S.front) labels.push('front');
      if (i === S.rear) labels.push('rear');
      ptr.innerHTML = '';
      labels.forEach((t) => {
        const s = document.createElement('span');
        s.textContent = '▲ ' + t;
        ptr.appendChild(s);
      });
      const isLive = info.kind === 'live';
      if (isLive && !this.prevLive[i]) box.classList.add('enter');
      live.push(isLive);
    }
    this.prevLive = live;

    this.els.floor.textContent = S.rear < 0 ? `rear = ${S.rear} (nothing added yet)` : '';
    this.els.legend.textContent = ghosts
      ? 'Faded values are stale: still in the array, but not part of the queue.'
      : '';
  }
}
