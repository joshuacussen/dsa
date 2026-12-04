/* Settings come from the URL (which locks them) or from localStorage (which remembers them).

   ?ds=stack | queue              which data structure to show (hides the navigation)
   ?top=last-item | next-free     which convention the stack's top pointer uses
   ?rear=last-item | next-free    which convention the queue's rear pointer uses
   ?style=oop | procedural        how the code is written
   ?lang=python | ocr             which language the code is shown in
   ?code=off                      hide the code completely (no toggle)
   ?code=on                       show the code at first (toggle still available)
   ?vars=off                      hide the top pointer and the variable chips

   A setting that is fixed by the URL also hides its control, so a link can set a task
   such as "work out how this stack behaves" without giving the answer away. */

const params = new URLSearchParams(location.search);

const ALIASES = {
  python: 'py',
  procedural: 'proc',
  procedure: 'proc',
  object: 'oop',
  last: 'last-item',
  lastitem: 'last-item',
  next: 'next-free',
  nextfree: 'next-free'
};

function read(key) {
  try { return localStorage.getItem('dsv.' + key); } catch (e) { return null; }
}
function write(key, value) {
  try { localStorage.setItem('dsv.' + key, value); } catch (e) { /* ignore */ }
}

function choice(key, values, fallback) {
  if (params.has(key)) {
    const raw = params.get(key).toLowerCase().trim();
    const v = ALIASES[raw] || raw;
    if (values.includes(v)) return { value: v, locked: true };
  }
  const stored = read(key);
  return { value: values.includes(stored) ? stored : fallback, locked: false };
}

const codeParam = params.has('code') ? params.get('code').toLowerCase().trim() : null;
let code;
if (codeParam === 'off') code = { value: false, locked: true };
else if (codeParam === 'on') code = { value: true, locked: false, fromUrl: true };
else code = { value: read('code') === 'on', locked: false };

export const settings = {
  ds: choice('ds', ['stack', 'queue'], 'stack'),
  top: choice('top', ['last-item', 'next-free'], 'last-item'),
  rear: choice('rear', ['last-item', 'next-free'], 'last-item'),
  style: choice('style', ['oop', 'proc'], 'oop'),
  lang: choice('lang', ['py', 'ocr'], 'py'),
  code,
  vars: (params.get('vars') || '').toLowerCase() !== 'off'
};

export function update(key, value) {
  const s = settings[key];
  s.value = value;
  if (!s.locked && !s.fromUrl) write(key, key === 'code' ? (value ? 'on' : 'off') : value);
}
