/* The watch window: the variables of the running code, as a debugger shows them.

   It is given a list of blocks and draws them; it knows nothing about stacks or queues.

     block = { title, active?, kind?, frame?, from?, rows: [row] }
     row   = { name, value, changed?, old?, unset? }

   - `frame` marks a call frame. Consecutive frames are drawn as one vertical call stack with the
     newest (running) frame on top; `from` says where that frame was called from.
   - `active` outlines the frame the code is currently in.
   - `changed` highlights a row whose value changed in the last step, and `old` (if given) is
     shown crossed through in front of the new value.
   - `unset` is a local that exists in the function but has not been assigned yet. */

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function blockEl(b) {
  const box = el('div', 'wblock' + (b.active ? ' active' : '') + (b.kind ? ' ' + b.kind : ''));
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', b.title);
  box.appendChild(el('h3', '', b.title));
  if (b.from) box.appendChild(el('p', 'wfrom', b.from));
  if (!b.rows.length) box.appendChild(el('p', 'wnone', b.kind === 'main' ? 'waiting for the call to finish' : 'no local variables'));
  for (const r of b.rows) {
    const row = el('div', 'wrow' + (r.changed ? ' changed' : ''));
    if (r.changed) row.title = 'Changed by the last line that ran';
    row.appendChild(el('span', 'wname', r.name));
    if (r.changed && r.old != null) row.appendChild(el('span', 'wold', r.old + ' →'));
    row.appendChild(r.unset ? el('span', 'wval unset', 'not assigned yet') : el('span', 'wval', r.value));
    box.appendChild(row);
  }
  return box;
}

export function renderWatch(container, blocks) {
  container.innerHTML = '';
  const frames = blocks.filter((b) => b.frame);
  let stack = null;
  for (const b of blocks) {
    if (!b.frame) { container.appendChild(blockEl(b)); continue; }
    if (stack) continue;
    stack = el('div', 'wstack');
    stack.setAttribute('role', 'group');
    stack.setAttribute('aria-label', 'Call stack');
    stack.appendChild(el('h3', 'wstack-title', 'Call stack'));
    for (const f of [...frames].reverse()) stack.appendChild(blockEl(f));   // newest on top
    container.appendChild(stack);
  }
}
