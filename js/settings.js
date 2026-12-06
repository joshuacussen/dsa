/* Settings come from the URL (which locks them) or from localStorage (which remembers them).

   ?ds=stack | queue | list | hash | tree | graph which data structure to show (hides the navigation)
   ?impl=array | linked | linear | circular | bst | bstarray | bstmatrix probing | chaining (with ?ds=list: linked | array)
                                  which implementation of it (hides the selector); see README.md
   ?trav=recursive | iterative    trees: which way the traversals are written (hides the switch)
   ?top=last-item | next-free     which convention the stack's top pointer uses
   ?rear=last-item | next-free    which convention the queue's rear pointer uses
   ?empty=keep | reset            linear queue: what happens to the pointers when it empties
   ?style=oop | procedural        how the code is written
   ?lang=python | ocr (or erl)             which language the code is shown in
   ?code=off                      hide the code completely (no toggle)
   ?code=on                       show the code at first (toggle still available)
   ?codesize=s | m | l | xl       size of the code and watch window text; hides its control
   ?anim=on | off                 animate changes in the linked drawings (on by default)
   ?stack=on | off                show or hide the call stack card (needs the code showing)
   ?watch=on | off                show or hide the watch window (hides its control)
   ?zoom=100 | 125 | 150          text and drawing size (for projecting); hides the zoom control
   ?vars=off                      hide the top pointer, the state notes and the watch window

   A setting that is fixed by the URL also hides its control, so a link can set a task
   such as "work out how this stack behaves" without giving the answer away. */

const params = new URLSearchParams(location.search);

const ALIASES = {
  python: 'py',
  erl: 'ocr',
  small: 's',
  medium: 'm',
  large: 'l',
  xlarge: 'xl',
  procedural: 'proc',
  procedure: 'proc',
  object: 'oop',
  last: 'last-item',
  lastitem: 'last-item',
  next: 'next-free',
  nextfree: 'next-free',
  continue: 'keep',
  carryon: 'keep',
  recursive: 'rec',
  recursion: 'rec',
  iterative: 'iter',
  iteration: 'iter'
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

/** The implementation of a structure: fixed by ?impl= if that names one of its implementations,
 *  otherwise remembered per structure. */
export function implementation(ds, ids, fallback) {
  const raw = params.has('impl') ? params.get('impl').toLowerCase().trim() : null;
  if (raw && ids.includes(raw)) return { value: raw, locked: true };
  const stored = read('impl.' + ds);
  return { value: ids.includes(stored) ? stored : fallback, locked: false };
}
export function updateImplementation(ds, value) {
  write('impl.' + ds, value);
}
/** Whether the URL named an implementation (so a link can pick a structure by it alone). */
export const urlImplementation = params.has('impl') ? params.get('impl').toLowerCase().trim() : null;
export const urlHasDs = params.has('ds');

const codeParam = params.has('code') ? params.get('code').toLowerCase().trim() : null;
let code;
if (codeParam === 'off') code = { value: false, locked: true };
else if (codeParam === 'on') code = { value: true, locked: false, fromUrl: true };
else code = { value: read('code') === 'on', locked: false };

const stackParam = params.has('stack') ? params.get('stack').toLowerCase().trim() : null;
let stack;
if (stackParam === 'off') stack = { value: false, locked: true };
else if (stackParam === 'on') stack = { value: true, locked: true };
else stack = { value: read('stack') !== 'off', locked: false };

const varsOn = (params.get('vars') || '').toLowerCase() !== 'off';
const watchParam = params.has('watch') ? params.get('watch').toLowerCase().trim() : null;
let watch;
if (!varsOn || watchParam === 'off') watch = { value: false, locked: true };
else if (watchParam === 'on') watch = { value: true, locked: true };
else watch = { value: read('watch') !== 'off', locked: false };

const animParam = params.has('anim') ? params.get('anim').toLowerCase().trim() : null;
let anim;
if (animParam === 'off') anim = { value: false, locked: true };
else if (animParam === 'on') anim = { value: true, locked: true };
else anim = { value: read('anim') !== 'off', locked: false };

export const settings = {
  ds: choice('ds', ['stack', 'queue', 'list', 'hash', 'tree', 'graph'], 'stack'),
  hash: choice('hash', ['mod', 'fold', 'ascii'], 'mod'),
  graph: choice('graph', ['cycle', 'tree', 'parts', 'directed'], 'cycle'),
  top: choice('top', ['last-item', 'next-free'], 'last-item'),
  rear: choice('rear', ['last-item', 'next-free'], 'last-item'),
  empty: choice('empty', ['keep', 'reset'], 'keep'),
  style: choice('style', ['oop', 'proc'], 'oop'),
  trav: choice('trav', ['rec', 'iter'], 'rec'),
  lang: choice('lang', ['py', 'ocr'], 'py'),
  code,
  stack,
  watch,
  anim,
  codesize: choice('codesize', ['s', 'm', 'l', 'xl'], 'm'),
  zoom: choice('zoom', ['100', '125', '150'], '100'),
  vars: varsOn
};

export function update(key, value) {
  const s = settings[key];
  s.value = value;
  if (!s.locked && !s.fromUrl) write(key, key === 'code' || key === 'stack' || key === 'watch' || key === 'anim' ? (value ? 'on' : 'off') : value);
}

/** Remember a value that is not one of the choices above (such as the divider position). */
/** Whether a card is folded away (its header button), remembered per card. */
export const collapsed = (id) => read('fold.' + id) === '1';
export const setCollapsed = (id, v) => write('fold.' + id, v ? '1' : '0');

export function stored(key) { return read(key); }
export function store(key, value) { write(key, String(value)); }
