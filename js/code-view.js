/* Turns an operation's listing into code for the chosen language and style.

   Listings are written once per convention using tokens such as {top}, {items}, {max_size}.
   Here those tokens are expanded, the function header is added, and the result is
   coloured. Python OOP gets "self." in front of attributes; everything else uses
   plain names. */

const KW = {
  py: ['def', 'if', 'elif', 'else', 'return', 'raise', 'None', 'True', 'False', 'class', 'global', 'while', 'not', 'is', 'and', 'or', 'for', 'in', 'range', 'print'],
  ocr: ['procedure', 'endprocedure', 'function', 'endfunction', 'if', 'then', 'else', 'endif',
        'return', 'throw', 'null', 'public', 'private', 'class', 'endclass', 'global', 'array', 'new', 'MOD',
        'elseif', 'while', 'endwhile', 'true', 'false', 'and', 'or', 'for', 'to', 'next', 'print']
};

export function highlight(text, lang) {
  const re = new RegExp('("[^"]*")|(?<!\\.)\\b(' + KW[lang].join('|') + ')\\b|\\b(Exception)\\b|\\b(\\d+)\\b', 'g');
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(re, (m, s, k, f, n) =>
      s ? `<span class="t-str">${s}</span>` :
      k ? `<span class="t-kw">${k}</span>` :
      f ? `<span class="t-fn">${f}</span>` :
          `<span class="t-num">${n}</span>`);
}

/* Any {name} in a listing is an attribute of the structure (top, items, size, front, rear,
   length ...). Python OOP writes it as self.name; everything else uses the plain name. */
export function expand(text, lang, style) {
  const p = lang === 'py' && style === 'oop' ? 'self.' : '';
  return text.replace(/\{(\w+)\}/g, (m, k) => p + k);
}

/** Full listing for one operation: header, optional extras, body, footer. */
export function listing(op, lang, style) {
  const out = [];
  const params = op.params || [];
  if (lang === 'py') {
    const ps = style === 'oop' || op.ctor ? ['self', ...params] : params;
    out.push({ id: 'def', ind: 0, text: `def ${op.name.py}(${ps.join(', ')}):` });
    if (style === 'proc' && !op.ctor && op.assigns && op.assigns.length) out.push({ id: 'global', ind: 1, text: 'global ' + op.assigns.join(', ') });
  } else {
    const vis = style === 'oop' || op.ctor ? 'public ' : '';
    out.push({ id: 'def', ind: 0, text: `${vis}${op.kind} ${op.name.ocr}(${(op.ocrParams || params).join(', ')})` });
  }
  for (const l of op.lines) {
    const t = l[lang];
    if (t == null) continue;
    out.push({ id: l.id, ind: l.ind, text: expand(t, lang, style) });
  }
  if (lang === 'ocr') out.push({ id: 'end', ind: 0, text: 'end' + op.kind });
  return out;
}

export function renderListing(container, lines, lang) {
  container.innerHTML = '';
  lines.forEach((l, i) => {
    const d = document.createElement('div');
    d.className = 'ln';
    if (l.id) d.dataset.id = l.id;
    d.innerHTML = `<span class="num">${i + 1}</span><span style="padding-left:${l.ind * 4}ch">${highlight(l.text, lang)}</span>`;
    container.appendChild(d);
  });
}

/** Marks the line with this id. `cls` is 'active' (about to run) or 'calling' (waiting for a call to return). */
export function setActive(container, id, cls = 'active') {
  container.querySelectorAll('.ln').forEach((el) => el.classList.toggle(cls, !!id && el.dataset.id === id));
}

export function formatValue(v, lang) {
  if (v === null) return lang === 'py' ? 'None' : 'null';
  if (v === true) return lang === 'py' ? 'True' : 'true';
  if (v === false) return lang === 'py' ? 'False' : 'false';
  if (Array.isArray(v)) return `[${v.map((x) => formatValue(x, lang)).join(', ')}]`;
  return String(v);
}
