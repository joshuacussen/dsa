import { settings, update, stored, store, collapsed, setCollapsed, implementation, updateImplementation, urlImplementation, urlHasDs } from './settings.js';
import { structures, STRUCTURE_IDS, conventionFor } from './structures/index.js';
import { Runner } from './engine.js';
import { renderWatch, renderStack } from './watch-view.js';
import { listing, renderListing, setActive, formatValue } from './code-view.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

const INTRO_CODE = 'Choose an operation. In step mode you move through the code one line at a time.';
const introPlay = () => `Try the operations and watch how the ${struct.noun} behaves.`;

const runner = new Runner();

// A structure (stack, queue) has implementations; `struct` is the implementation being shown.
function initialStructure() {
  // ?impl=linear alone is enough to pick the queue
  if (!urlHasDs && urlImplementation) {
    const id = STRUCTURE_IDS.find((d) => urlImplementation in structures[d].implementations);
    if (id) return id;
  }
  return settings.ds.value;
}
let group = structures[initialStructure()];   // the structure: stack or queue
let implSetting = implementation(group.id, Object.keys(group.implementations), group.defaultImpl);
let struct = group.implementations[implSetting.value];
let view = null;                              // its view, built in setStructure()
let size = 6;
let S = null;               // the structure's state
let L = {};                 // local variables of the running operation
let viewOp = 'push';        // which listing the code panel shows
let curLine = null, curMsg = '', curErr = false, curHl = null;
let animNext = false;                  // the next render() is a forward step, so it may animate
let jumping = false;                   // true while recreating a position (step back, redo), which never animates
let curFrame = null, curFrom = null, curArgs = [];   // the innermost open call, if any
let curFrames = [];                    // every open call, outermost first: [{ frame, from, args }]   // set while one operation is running another (pop calling isEmpty)
let curLines = [];                     // the listing shown in the main code panel
let hasResult = false, resultVal = null;
let raisedVal = null;                  // the exception an operation ended with, if any

// History, so that the person can step back (and forward again): the operations run since the
// last reset, each with the state it started from. Any position is recreated by replaying the
// operation from that state, which works because operations are deterministic.
let tl = [];                  // [{ key, arg, S0 }]
let at = -1;                  // the operation shown now (-1: before the first one)
// Watch window: values at the previous step, and what has changed since (key -> old value or null)
let lastSnap = new Map(), changed = new Map();
let intro = true;

const conv = () => conventionFor(struct, (k) => settings[k].value);
/** Whether this implementation has traversals written both ways (so the Recursive/Iterative switch applies). */
const hasVariants = () => struct.opOrder.some((k) => struct.opMeta[k].iterative);
/** The operations to offer: all of them, except the traversals written the other way. */
const visibleOps = () => struct.opOrder.filter((k) => {
  const m = struct.opMeta[k];
  return settings.trav.value === 'iter' ? !m.recursive : !m.iterative;
});
/** The same traversal written the other way (pre_order and pre_order_iterative), so a switch keeps your place. */
const counterpart = (k) => (k.endsWith('Iter') ? k.slice(0, -4) : struct.opMeta[k + 'Iter'] ? k + 'Iter' : k);
const lang = () => settings.lang.value;
const style = () => settings.style.value;

/* ---------- code panel ---------- */
function buildCode() {
  const c = conv();
  const lines = viewOp === 'setup'
    ? c.setup(lang(), style(), size, { trav: settings.trav.value })
    : listing(c.ops[viewOp], lang(), style());
  curLines = lines;
  renderListing($('#code'), lines, lang());

  const tabs = $('#tabs');
  tabs.innerHTML = '';
  [...visibleOps(), 'setup'].forEach((k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.view = k;
    b.textContent = k === 'setup' ? 'setup' : struct.opMeta[k].name[lang()] + '()';
    b.setAttribute('aria-pressed', String(k === viewOp));
    tabs.appendChild(b);
  });
  $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang())));
  $$('[data-style]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.style === style())));
}

/* ---------- the watch window ---------- */
const camel = (k) => k.replace(/_(\w)/g, (x, c) => c.toUpperCase());
// names as the code writes them: self.max_size, max_size, or maxSize in OCR ERL
const localName = (k) => (lang() === 'ocr' ? camel(k) : k);
const attrName = (k) => (lang() === 'ocr' ? camel(k) : style() === 'oop' ? 'self.' + k : k);

/** Key prefix for the innermost open call's variables (a new call, even of the same function, is a new frame). */
const framePrefix = () => (curFrames.length ? `f${curFrames.length - 1}.${curFrames[curFrames.length - 1].frame}.` : null);

function snapshot() {
  const m = new Map();
  struct.vars(S).forEach(([k, v]) => m.set('a.' + k, formatValue(v, lang())));
  Object.keys(L).forEach((k) => m.set('l.' + k, formatValue(L[k], lang())));
  const pre = framePrefix();
  if (pre) {
    const f = curFrames[curFrames.length - 1];
    f.args.forEach((a, i) => m.set(pre + 'p.' + i, formatValue(a, lang())));
    Object.keys(f.locals || {}).forEach((k) => m.set(pre + 'l.' + k, formatValue(f.locals[k], lang())));
  }
  return m;
}

/** Work out what changed since the previous step. */
function noteChanges() {
  const now = snapshot();
  changed = new Map();
  now.forEach((v, k) => { if (lastSnap.get(k) !== v) changed.set(k, lastSnap.has(k) ? lastSnap.get(k) : null); });
  lastSnap = now;
}

function watchBlocks(showCode) {
  const row = (key, name, value) => ({ name, value, changed: changed.has(key), old: changed.get(key) });
  const blocks = [{
    title: style() === 'oop' ? 'Attributes' : 'Global variables',
    rows: struct.vars(S).map(([k, v]) => row('a.' + k, attrName(k), formatValue(v, lang())))
  }];
  const key = at >= 0 ? tl[at].key : null;
  if (showCode && key && !intro) {
    const def = struct.opMeta[key];
    const params = def.params || [];
    const inCall = curFrame !== null;
    blocks.push({
      title: `${def.name[lang()]}(${params.join(', ')})`,
      active: !inCall,
      rows: [...params, ...(def.locals || [])].map((n) =>
        (n in L ? row('l.' + n, localName(n), formatValue(L[n], lang())) : { name: localName(n), unset: true }))
    });
    if (inCall) {
      // the function running now: its parameters, then its own local variables
      const f = curFrames[curFrames.length - 1];
      const cm = { ...struct.opMeta[curFrame], ...(conv().ops[curFrame] || {}) };   // a convention's own callee (a hash function) has its own locals
      const names = lang() === 'ocr' ? (cm.ocrParams || cm.params || []) : (cm.params || []);
      const pre = framePrefix();
      blocks.push({
        title: `${cm.name[lang()]}(${names.join(', ')})`,
        active: true,
        rows: [
          ...names.map((n, i) => row(pre + 'p.' + i, n, formatValue(curArgs[i], lang()))),
          ...(cm.locals || []).map((n) => (n in f.locals
            ? row(pre + 'l.' + n, localName(n), formatValue(f.locals[n], lang()))
            : { name: localName(n), unset: true }))
        ]
      });
    }
  }
  if (hasResult) blocks.push({ title: 'Returned', kind: 'returned', rows: [{ name: 'value', value: formatValue(resultVal, lang()) }] });
  if (raisedVal !== null && showCode) blocks.push({ title: 'Exception raised', kind: 'returned raised', rows: [{ name: 'message', value: `"${raisedVal}"` }] });
  return blocks;
}

/** An argument as the code would show it: a traversal's starting place is described by the structure (Node(50)). */
const argText = (key, a) => formatValue(struct.opMeta[key].rootArg ? struct.rootArg.arg(S, a) : a, lang());
/** The line number of a listing line in an operation (0 if it is not there). */
const lineNo = (key, id) => listing(conv().ops[key], lang(), style()).findIndex((l) => l.id === id) + 1;

/** The running functions, newest first, ending with the main program. */
function stackFrames() {
  const entry = at >= 0 && !intro && runner.running ? tl[at] : null;
  const frames = [];
  if (entry) {
    const name = (k) => struct.opMeta[k].name[lang()];
    const parentOf = (i) => (i === 0 ? entry.key : curFrames[i - 1].frame);
    for (let i = curFrames.length - 1; i >= 0; i--) {
      const f = curFrames[i];
      frames.push({
        title: `${name(f.frame)}(${f.args.map((x) => formatValue(x, lang())).join(', ')})`,
        from: `called from line ${lineNo(parentOf(i), f.from)}`,
        active: i === curFrames.length - 1
      });
    }
    frames.push({ title: `${name(entry.key)}(${entry.arg !== undefined ? argText(entry.key, entry.arg) : ''})`, from: 'called from the main program', active: curFrames.length === 0 });
  }
  frames.push({ title: 'Main program', active: !entry });
  return frames;
}

/* ---------- rendering ---------- */
function render() {
  const showCode = settings.code.value;
  // Animate only a forward step, and not for people who have asked their system for less motion.
  const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animate = animNext && !jumping && showCode && settings.anim.value && !calm && runner.delay > 0
    ? Math.round(Math.min(450, runner.delay * 0.7)) : 0;
  animNext = false;
  view.render(S, conv(), showCode ? curHl : null, { animate });

  const msg = $('#msg');
  msg.textContent = intro ? (showCode ? INTRO_CODE : introPlay()) : curMsg;
  msg.classList.toggle('err', !intro && curErr);

  renderWatch($('#watch'), watchBlocks(showCode));
  renderStack($('#stack'), stackFrames());

  const inCall = showCode && curFrames.length > 0;
  setActive($('#code'), showCode && !inCall ? curLine : null);
  setActive($('#code'), inCall ? curFrames[0].from : null, 'calling');
  $('#callBox').hidden = !inCall;
  if (!inCall) $('#callCode').innerHTML = '';
  if (inCall) {
    const parent = curFrames.length > 1 ? curFrames[curFrames.length - 2].frame : tl[at].key;
    $('#callTitle').textContent = `${struct.opMeta[curFrame].name[lang()]}(${curArgs.map((a) => formatValue(a, lang())).join(', ')}) called from line ${lineNo(parent, curFrom)}`;
    renderListing($('#callCode'), listing(conv().ops[curFrame], lang(), style()), lang());
    setActive($('#callCode'), curLine);
  }

  const running = runner.running;
  $$('[data-op]').forEach((b) => (b.disabled = running));
  $('#val').disabled = running;
  $('#size').disabled = running;
  $('#pointer').disabled = running;
  $('#option').disabled = running;
  $('#impl').disabled = running;
  $$('[data-trav]').forEach((b) => (b.disabled = running));
  $('#next').disabled = !(running ? runner.mode === 'step' : at + 1 < tl.length);
  $('#back').disabled = at < 0;
  $('#skip').disabled = !running;
  $('#over').disabled = !(running && runner.mode === 'step');
  $$('#tabs button').forEach((b) => (b.disabled = running));
}

function applyVisibility() {
  const showCode = settings.code.value;
  const showWatch = settings.watch.value;
  // the right-hand column holds the code, the watch window and the call stack; it goes when none of them is shown
  $('#side').hidden = !showCode && !showWatch;
  $('#codeCard').hidden = !showCode;
  $('#stepCard').hidden = !showCode;
  $('#watchCard').hidden = !showWatch;
  $('#stackCard').hidden = !showCode || !settings.stack.value;
  $('#showWatchWrap').hidden = settings.watch.locked;
  $('#showWatch').checked = showWatch;
  $('#animWrap').hidden = settings.anim.locked || !struct.animates || !showCode;
  $('#showAnim').checked = settings.anim.value;
  $('#showStackWrap').hidden = settings.stack.locked || !showCode;
  $('#showStack').checked = settings.stack.value;
  $('#grid').classList.toggle('no-code', !showCode && showWatch);     // a narrow column for the watch window alone
  $('#grid').classList.toggle('no-side', !showCode && !showWatch);
  $('#divider').hidden = !showCode;
  $('#zoomWrap').hidden = settings.zoom.locked;
  $('#codeSizeWrap').hidden = settings.codesize.locked;
  $('#showCodeWrap').hidden = settings.code.locked;
  $('#showCode').checked = showCode;
  $('#pointerWrap').hidden = !struct.pointerKey || settings[struct.pointerKey].locked;
  $('#sizeWrap').hidden = !!struct.noSize;
  const opt = struct.options && struct.options[0];
  $('#optionWrap').hidden = !opt || settings[opt.key].locked;
  $('#implWrap').hidden = Object.keys(group.implementations).length < 2 || implSetting.locked;
  $$('#nav [data-ds]').forEach((b) => { b.hidden = settings.ds.locked; });
  $('#navSoon').hidden = settings.ds.locked;
  $('#travWrap').hidden = !hasVariants() || settings.trav.locked;
  $$('[data-trav]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.trav === settings.trav.value)));
  $('#langSeg').hidden = settings.lang.locked;
  $('#styleSeg').hidden = settings.style.locked;
  document.body.classList.toggle('no-vars', !settings.vars);
}

/* ---------- running operations ---------- */
function resetState() {
  runner.stop();
  S = conv().init(size);
  $('#val').maxLength = struct.maxLength ? struct.maxLength(S) : 4;   // a hash table's words or long numbers need more
  L = {};
  hasResult = false; resultVal = null; raisedVal = null;
  curLine = null; curHl = null; curErr = false; curMsg = '';
  curFrame = null; curFrom = null; curFrames = [];
  intro = true;
  tl = []; at = -1;
  lastSnap = snapshot(); changed = new Map();
  view.build(size);
  buildCode();
  render();
}

function shake() {
  const st = $('#stage');
  st.classList.remove('shake');
  void st.offsetWidth;
  st.classList.add('shake');
}

/** (Re)create the running operation from the state it started in. */
function launch(entry) {
  viewOp = entry.key;
  buildCode();
  S = structuredClone(entry.S0);
  L = {}; hasResult = false; resultVal = null; raisedVal = null;
  curHl = null; curErr = false; curLine = null; curFrame = null; curFrom = null; curFrames = []; intro = false;
  // the parameter holds its argument from the start (a traversal's root argument is set by the operation itself)
  const m = struct.opMeta[entry.key];
  if (m.params && m.params.length && !m.rootArg && entry.arg !== undefined) L[m.params[0]] = entry.arg;
  lastSnap = snapshot(); changed = new Map();
  runner.start(conv().ops[entry.key].gen(S, L, entry.arg));
}

function startOp(key) {
  if (runner.running) return;
  let arg;
  if ((struct.opMeta[key].params || []).length && !struct.opMeta[key].rootArg) {      // value, key: the box
    const raw = $('#val').value.trim();
    // An empty box means "pick for me": something new to add, or something that is there to find or remove.
    // (It is picked now, before the operation starts, so that stepping back replays the same value.)
    const there = (key !== struct.valueOp || struct.pickExisting) && struct.values ? struct.values(S) : [];
    arg = raw !== '' ? raw
      : there.length ? there[Math.floor(Math.random() * there.length)]
        : struct.randomArg ? struct.randomArg(S) : String(Math.floor(Math.random() * 99) + 1);
    if (struct.parseArg) arg = struct.parseArg(arg, S);      // a graph's box takes a vertex's name; the code gets its number
    $('#val').value = '';
  } else if (struct.opMeta[key].rootArg) {
    arg = struct.rootArg.start(S);          // a traversal is called with the root (a node, an index or a node number)
  }
  tl = tl.slice(0, at + 1);                 // starting something new drops any "forward" history
  tl.push({ key, arg, S0: structuredClone(S) });
  at = tl.length - 1;
  launch(tl[at]);
  if (!settings.code.value) {
    runner.runAll();            // code hidden: show only the outcome
    return;
  }
  runner.advance();
  runner.schedule();
  if (runner.mode === 'step') $('#next').focus();   // so Space or Enter steps on, with no mouse trip
}

function setMode(mode) {
  $$('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.mode === mode)));
  runner.setMode(mode);
}

/** Show step number p (1 is the first line; one past the last step is "finished") of operation i. */
function goTo(i, p) {
  setMode('step');                          // going back means the person is in control
  jumping = true;
  at = i;
  launch(tl[i]);
  for (let n = 1; n < p; n++) runner.advance(true);
  if (p > 1) lastSnap = snapshot();         // so only the last step's changes are highlighted
  runner.advance();
  jumping = false;
}

/** Show operation i as finished. */
function goToEnd(i) {
  setMode('step');
  jumping = true;
  at = i;
  launch(tl[i]);
  runner.runAll();
  jumping = false;
}

function showInitial() {
  setMode('step');
  runner.stop();
  at = -1;
  S = structuredClone(tl[0].S0);
  L = {}; hasResult = false; resultVal = null; raisedVal = null;
  curLine = null; curHl = null; curErr = false; curMsg = ''; curFrame = null; curFrom = null; curFrames = [];
  intro = true;
  lastSnap = snapshot(); changed = new Map();
  buildCode();
  jumping = true;
  render();
  jumping = false;
}

function stepBack() {
  if (at < 0) return;
  const p = runner.finished ? runner.steps + 1 : runner.steps;   // where we are in this operation
  if (settings.code.value && p > 1) goTo(at, p - 1);
  else if (at === 0) showInitial();       // (with the code hidden this undoes a whole operation)
  else goToEnd(at - 1);
}

function stepForward() {
  if (runner.running) runner.advance();
  else if (at + 1 < tl.length) {
    // carry on into the next recorded operation (all of it, if the steps are hidden)
    if (settings.code.value) goTo(at + 1, 1); else goToEnd(at + 1);
  }
}

/** Run the current line to the end, calls and all, and stop at the next line of this function (or its caller). */
function stepOver() {
  if (!runner.running) return;
  const depth = curFrames.length;
  jumping = true;                           // the steps in between are not shown, so nothing animates
  runner.advanceUntil((st) => (st.frames || []).length <= depth);
  jumping = false;
}

runner.onStep = (st) => {
  curLine = st.line;
  curFrame = st.frame || null;
  curFrom = st.from || null;
  curArgs = st.args || [];
  curFrames = st.frames || [];
  curMsg = st.msg;
  curHl = st.hl === undefined ? null : st.hl;
  curErr = !!st.error;
  noteChanges();
  if (st.error) shake();
  animNext = true;
  render();
};

runner.onFinish = (v) => {
  curLine = null; curHl = null; curFrame = null; curFrom = null; curFrames = [];
  curMsg = v.msg || 'Done.';
  curErr = !!v.error;
  if ('ret' in v) { hasResult = true; resultVal = v.ret; }
  if (v.raised) raisedVal = v.raised;
  noteChanges();
  if (v.error) shake();
  animNext = true;
  render();
};

/* ---------- events ---------- */
$('#next').addEventListener('click', stepForward);
$('#over').addEventListener('click', stepOver);
$('#back').addEventListener('click', stepBack);
$('#skip').addEventListener('click', () => runner.runAll());
$('#reset').addEventListener('click', resetState);
$('#val').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  startOp(visibleOps().includes(struct.valueOp) ? struct.valueOp : counterpart(struct.valueOp));
});

$$('[data-mode]').forEach((b) => b.addEventListener('click', () => {
  setMode(b.dataset.mode);
  render();
}));

$('#speed').addEventListener('input', (e) => { runner.delay = 1300 - Number(e.target.value) * 110; });

$$('[data-lang]').forEach((b) => b.addEventListener('click', () => {
  update('lang', b.dataset.lang);
  buildCode(); render();
}));
$$('[data-style]').forEach((b) => b.addEventListener('click', () => {
  update('style', b.dataset.style);
  buildCode(); render();
}));

$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-view]');
  if (!b || runner.running) return;
  viewOp = b.dataset.view;
  curLine = null;
  buildCode(); render();
});

$('#pointer').addEventListener('change', (e) => { update(struct.pointerKey, e.target.value); resetState(); });
$('#option').addEventListener('change', (e) => { update(struct.options[0].key, e.target.value); resetState(); });
$('#impl').addEventListener('change', (e) => {
  updateImplementation(group.id, e.target.value);
  setStructure(group.id, e.target.value);
});
$('#size').addEventListener('change', (e) => { size = Number(e.target.value); resetState(); });

$('#showAnim').addEventListener('change', (e) => update('anim', e.target.checked));

$('#showStack').addEventListener('change', (e) => {
  update('stack', e.target.checked);
  applyVisibility();
});

$('#showWatch').addEventListener('change', (e) => {
  update('watch', e.target.checked);
  applyVisibility();
});

/* The View and Link menus (one open at a time). View: which cards are shown, and how things look.
   Link: a URL that opens this structure, implementation and variant, ready to paste into a lesson. */
const menus = [['#viewBtn', '#viewPanel'], ['#linkBtn', '#linkPanel']];
function openMenu(btn, open) {
  menus.forEach(([b, p]) => {
    const on = open && b === btn;
    $(p).hidden = !on;
    $(b).setAttribute('aria-expanded', String(on));
  });
}
const openView = (open) => openMenu('#viewBtn', open);
menus.forEach(([b, p]) => $(b).addEventListener('click', () => openMenu(b, $(p).hidden)));
document.addEventListener('click', (e) => { if (!e.target.closest('.viewmenu')) openMenu(null, false); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = menus.find(([, p]) => !$(p).hidden);
  if (open) { openMenu(null, false); $(open[0]).focus(); }
});

const LONG = { rec: 'recursive', iter: 'iterative', proc: 'procedural', py: 'python' };
/** The link for what is on screen: the structure, its implementation and the settings that change how it
 *  behaves; optionally the code's style and language and whether the code starts open. Other options in the
 *  current address (zoom, vars and so on) are kept. Every option in a link fixes that setting for whoever opens it. */
function currentLink() {
  const url = new URL(location.href);
  const q = url.searchParams;
  ['ds', 'impl', 'trav', 'style', 'lang', 'top', 'rear', 'empty', 'hash', 'graph'].forEach((k) => q.delete(k));
  q.set('ds', group.id);
  q.set('impl', implSetting.value);
  const keys = [struct.pointerKey, ...(struct.options || []).map((o) => o.key)].filter(Boolean);
  keys.forEach((k) => q.set(k, settings[k].value));
  if (hasVariants()) q.set('trav', LONG[settings.trav.value] || settings.trav.value);
  if ($('#linkStyle').checked) {
    q.set('style', LONG[settings.style.value] || settings.style.value);
    q.set('lang', LONG[settings.lang.value] || settings.lang.value);
  }
  if (q.get('code') !== 'off') {
    if ($('#linkCode').checked) q.set('code', 'on'); else q.delete('code');
  }
  url.hash = '';
  return url.toString().replace(/%2C/g, ',');
}
function showLink() { $('#linkUrl').value = currentLink(); $('#linkCopy').textContent = 'Copy link'; }
$('#linkBtn').addEventListener('click', () => {
  if ($('#linkPanel').hidden) return;
  // start from what is on screen: the code open, and the style and language if the address already fixed them
  $('#linkCode').checked = settings.code.value;
  $('#linkStyle').checked = settings.style.locked || settings.lang.locked;
  $('#linkCodeWrap').hidden = settings.code.locked;
  showLink();
});
['#linkStyle', '#linkCode'].forEach((id) => $(id).addEventListener('change', showLink));
$('#linkUrl').addEventListener('focus', (e) => e.target.select());
$('#linkCopy').addEventListener('click', async () => {
  const text = currentLink();
  $('#linkUrl').value = text;
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { /* fall back below */ }
  if (!ok) { $('#linkUrl').select(); try { ok = document.execCommand('copy'); } catch (e) { /* leave it selected */ } }
  $('#linkCopy').textContent = ok ? 'Copied' : 'Press Ctrl+C to copy';
});

/* Cards that can be folded away from their header (remembered). */
$$('.collapsible').forEach((card) => {
  const btn = card.querySelector('.cardtoggle');
  const set = (folded) => {
    card.classList.toggle('folded', folded);
    btn.setAttribute('aria-expanded', String(!folded));
    card.querySelector('.cardbody').hidden = folded;
  };
  set(collapsed(card.id));
  btn.addEventListener('click', () => { const f = !card.classList.contains('folded'); setCollapsed(card.id, f); set(f); });
});

$('#showCode').addEventListener('change', (e) => {
  update('code', e.target.checked);
  if (!e.target.checked) runner.runAll();   // finish any run quietly
  applyVisibility();
  render();
});

$('#theme').checked = document.documentElement.dataset.theme === 'dark';
$('#theme').addEventListener('change', (e) => {
  const t = e.target.checked ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('theme', t); } catch (e) { /* ignore */ }
});

document.addEventListener('keydown', (e) => {
  const keys = { ArrowRight: ['#next', stepForward], ArrowLeft: ['#back', stepBack], ArrowDown: ['#over', stepOver] };
  if (!keys[e.key] || e.defaultPrevented) return;
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'select') return;
  const [button, act] = keys[e.key];
  if ($(button).disabled) return;          // (so the down arrow scrolls the page as usual when there is nothing to step over)
  e.preventDefault();
  act();
});

/* ---------- choosing a structure ---------- */
function setStructure(dsId, implId) {
  runner.stop();
  group = structures[dsId];
  const ids = Object.keys(group.implementations);
  implSetting = implementation(dsId, ids, group.defaultImpl);
  if (implId && !implSetting.locked) implSetting = { value: implId, locked: false };
  struct = group.implementations[implSetting.value];
  viewOp = visibleOps()[0];
  view = struct.createView($('#stage'));

  $('#h-ds').textContent = struct.title;
  $('#pointerLabel').textContent = struct.pointerLabel || '';
  $('#reset').textContent = struct.clearLabel;
  $('#val').setAttribute('aria-label', 'Value to ' + struct.valueOp);
  if (struct.pointerKey) $('#pointer').value = settings[struct.pointerKey].value;
  $$('#nav [data-ds]').forEach((b) => b.setAttribute('aria-current', b.dataset.ds === dsId ? 'page' : 'false'));

  const implSel = $('#impl');
  implSel.innerHTML = '';
  ids.forEach((k) => {
    const o = document.createElement('option');
    o.value = k; o.textContent = group.implementations[k].label;
    implSel.appendChild(o);
  });
  implSel.value = implSetting.value;

  const opt = struct.options && struct.options[0];
  if (opt) {
    $('#optionLabel').textContent = opt.label;
    const sel = $('#option');
    sel.innerHTML = '';
    opt.choices.forEach(([value, text]) => {
      const o = document.createElement('option');
      o.value = value; o.textContent = text;
      sel.appendChild(o);
    });
    sel.value = settings[opt.key].value;
  }
  applyVisibility();

  buildOpButtons();
  resetState();
}

function buildOpButtons() {
  const ops = $('#opBtns');
  ops.innerHTML = '';
  visibleOps().forEach((k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.dataset.op = k;
    b.textContent = struct.opMeta[k].label;
    b.addEventListener('click', () => startOp(k));
    ops.appendChild(b);
  });
}

/* Recursive or iterative traversals: only changes which buttons and listings are offered, so the tree stays. */
$$('[data-trav]').forEach((b) => b.addEventListener('click', () => {
  if (runner.running || settings.trav.value === b.dataset.trav) return;
  update('trav', b.dataset.trav);
  if (!visibleOps().includes(viewOp) && viewOp !== 'setup') viewOp = counterpart(viewOp);
  buildOpButtons();
  applyVisibility();
  buildCode(); render();
}));

/* ---------- layout: draggable divider and zoom ---------- */
const SPLIT_MIN = 0.25, SPLIT_MAX = 0.75, SPLIT_DEFAULT = 0.5;
let split = Number(stored('split'));
if (!(split >= SPLIT_MIN && split <= SPLIT_MAX)) split = SPLIT_DEFAULT;

function applySplit() {
  split = Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, split));
  $('#grid').style.setProperty('--cols', `minmax(0, ${split}fr) 16px minmax(0, ${1 - split}fr)`);
  $('#divider').setAttribute('aria-valuenow', String(Math.round(split * 100)));
}

(function initDivider() {
  const div = $('#divider');
  const grid = $('#grid');
  const move = (e) => {
    const r = grid.getBoundingClientRect();
    split = (e.clientX - r.left - 8) / (r.width - 16);
    applySplit();
  };
  div.addEventListener('pointerdown', (e) => {
    div.setPointerCapture(e.pointerId);
    div.classList.add('dragging');
    document.body.classList.add('resizing');
    move(e);
  });
  div.addEventListener('pointermove', (e) => { if (div.hasPointerCapture(e.pointerId)) move(e); });
  const end = (e) => {
    if (!div.hasPointerCapture(e.pointerId)) return;
    div.releasePointerCapture(e.pointerId);
    div.classList.remove('dragging');
    document.body.classList.remove('resizing');
    store('split', split);
  };
  div.addEventListener('pointerup', end);
  div.addEventListener('pointercancel', end);
  div.addEventListener('dblclick', () => { split = SPLIT_DEFAULT; applySplit(); store('split', split); });
  div.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 0.1 : 0.03;
    if (e.key === 'ArrowLeft') split -= step;
    else if (e.key === 'ArrowRight') split += step;
    else if (e.key === 'Home') split = SPLIT_DEFAULT;
    else return;
    e.preventDefault();
    applySplit();
    store('split', split);
  });
  applySplit();
})();

const CODE_SIZES = { s: '.9rem', m: '1.05rem', l: '1.3rem', xl: '1.6rem' };
function applyCodeSize(v) {
  document.documentElement.style.setProperty('--code-size', CODE_SIZES[v]);
  $('#codeSize').value = v;
}
$('#codeSize').addEventListener('change', (e) => { update('codesize', e.target.value); applyCodeSize(e.target.value); });
applyCodeSize(settings.codesize.value);

function applyZoom(z) {
  document.documentElement.style.zoom = z === '100' ? '' : String(Number(z) / 100);
  document.documentElement.style.setProperty('--zoom', String(Number(z) / 100));    // so the side column still fits the screen
  $('#zoom').value = z;
}
$('#zoom').addEventListener('change', (e) => { update('zoom', e.target.value); applyZoom(e.target.value); });
applyZoom(settings.zoom.value);

/* ---------- init ---------- */
(function init() {
  const nav = $('#nav');
  STRUCTURE_IDS.slice().reverse().forEach((id) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.ds = id;
    b.textContent = structures[id].nav;
    b.addEventListener('click', () => {
      if (runner.running || id === group.id) return;
      update('ds', id);
      setStructure(id);
    });
    nav.prepend(b);
  });

  const sel = $('#size');
  for (let n = 3; n <= 8; n++) {
    const o = document.createElement('option');
    o.value = n; o.textContent = n;
    if (n === size) o.selected = true;
    sel.appendChild(o);
  }
  runner.delay = 1300 - Number($('#speed').value) * 110;

  setStructure(group.id, implSetting.value);
})();
