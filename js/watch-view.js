/* The watch window: the variables of the running code, as a debugger shows them.

   It is given a list of blocks and draws them; it knows nothing about stacks or queues.

     block = { title, active?, kind?, rows: [row] }
     row   = { name, value, changed?, old?, unset? }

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

export function renderWatch(container, blocks) {
  container.innerHTML = '';
  for (const b of blocks) {
    const box = el('div', 'wblock' + (b.active ? ' active' : '') + (b.kind ? ' ' + b.kind : ''));
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', b.title);
    box.appendChild(el('h3', '', b.title));
    if (!b.rows.length) box.appendChild(el('p', 'wnone', 'no local variables'));
    for (const r of b.rows) {
      const row = el('div', 'wrow' + (r.changed ? ' changed' : ''));
      if (r.changed) row.title = 'Changed by the last line that ran';
      row.appendChild(el('span', 'wname', r.name));
      if (r.changed && r.old != null) row.appendChild(el('span', 'wold', r.old + ' →'));
      row.appendChild(r.unset ? el('span', 'wval unset', 'not assigned yet') : el('span', 'wval', r.value));
      box.appendChild(row);
    }
    container.appendChild(box);
  }
}

/* The call stack: one box per running function, newest on top.

     frame = { title, from?, active? }

   `from` says where the frame was called from. The variables of the frames are in the watch window. */
export function renderStack(container, frames) {
  container.innerHTML = '';
  const list = el('ol', 'sframes');
  for (const f of frames) {
    const li = el('li', 'sframe' + (f.active ? ' active' : ''));
    li.appendChild(el('span', 'sname', f.title));
    if (f.from) li.appendChild(el('span', 'sfrom', f.from));
    list.appendChild(li);
  }
  container.appendChild(list);
}
