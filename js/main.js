import { settings, update, stored, store, implementation, updateImplementation, urlImplementation, urlHasDs } from './settings.js';
import { structures, STRUCTURE_IDS, conventionFor } from './structures/index.js';
import { Runner } from './engine.js';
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
let curFrame = null, curFrom = null;   // set while one operation is running another (pop calling isEmpty)
let curLines = [];                     // the listing shown in the main code panel
let hasResult = false, resultVal = null;
let intro = true;

const conv = () => conventionFor(struct, (k) => settings[k].value);
const lang = () => settings.lang.value;
const style = () => settings.style.value;

/* ---------- code panel ---------- */
function buildCode() {
  const c = conv();
  const lines = viewOp === 'setup'
    ? c.setup(lang(), style(), size)
    : listing(c.ops[viewOp], lang(), style());
  curLines = lines;
  renderListing($('#code'), lines, lang());

  const tabs = $('#tabs');
  tabs.innerHTML = '';
  [...struct.opOrder, 'setup'].forEach((k) => {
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

/* ---------- rendering ---------- */
function render() {
  const showCode = settings.code.value;
  view.render(S, conv(), showCode ? curHl : null);

  const msg = $('#msg');
  msg.textContent = intro ? (showCode ? INTRO_CODE : introPlay()) : curMsg;
  msg.classList.toggle('err', !intro && curErr);

  const vars = $('#vars');
  vars.innerHTML = '';
  const add = (text, cls) => {
    const c = document.createElement('span');
    c.className = 'chip' + (cls ? ' ' + cls : '');
    c.textContent = text;
    vars.appendChild(c);
  };
  // chips use the names the code uses: max_size in Python, maxSize in OCR pseudocode
  const chipName = (k) => (lang() === 'ocr' ? k.replace(/_(\w)/g, (m, c) => c.toUpperCase()) : k);
  struct.vars(S).forEach(([k, v]) => add(chipName(k) + ' = ' + v));
  if (showCode) Object.keys(L).forEach((k) => add(k + ' = ' + formatValue(L[k], lang())));
  if (hasResult) add('returned: ' + formatValue(resultVal, lang()), 'ret');

  const inCall = showCode && curFrame !== null;
  setActive($('#code'), showCode && !inCall ? curLine : null);
  setActive($('#code'), inCall ? curFrom : null, 'calling');
  $('#callBox').hidden = !inCall;
  if (!inCall) $('#callCode').innerHTML = '';
  if (inCall) {
    const fromNo = curLines.findIndex((l) => l.id === curFrom) + 1;
    $('#callTitle').textContent = `${struct.opMeta[curFrame].name[lang()]}() called from line ${fromNo}`;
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
  $('#next').disabled = !(running && runner.mode === 'step');
  $('#skip').disabled = !running;
  $$('#tabs button').forEach((b) => (b.disabled = running));
}

function applyVisibility() {
  const showCode = settings.code.value;
  $('#codeCard').hidden = !showCode;
  $('#steps').hidden = !showCode;
  $('#grid').classList.toggle('no-code', !showCode);
  $('#divider').hidden = !showCode;
  $('#zoomWrap').hidden = settings.zoom.locked;
  $('#showCodeWrap').hidden = settings.code.locked;
  $('#showCode').checked = showCode;
  $('#pointerWrap').hidden = settings[struct.pointerKey].locked;
  const opt = struct.options && struct.options[0];
  $('#optionWrap').hidden = !opt || settings[opt.key].locked;
  $('#implWrap').hidden = Object.keys(group.implementations).length < 2 || implSetting.locked;
  $$('#nav [data-ds]').forEach((b) => { b.hidden = settings.ds.locked; });
  $('#langSeg').hidden = settings.lang.locked;
  $('#styleSeg').hidden = settings.style.locked;
  document.body.classList.toggle('no-vars', !settings.vars);
}

/* ---------- running operations ---------- */
function resetState() {
  runner.stop();
  S = conv().init(size);
  L = {};
  hasResult = false; resultVal = null;
  curLine = null; curHl = null; curErr = false; curMsg = '';
  curFrame = null; curFrom = null;
  intro = true;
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

function startOp(key) {
  if (runner.running) return;
  viewOp = key;
  buildCode();
  let arg;
  if (key === struct.valueOp) {
    const raw = $('#val').value.trim();
    arg = raw === '' ? String(Math.floor(Math.random() * 99) + 1) : raw;
    $('#val').value = '';
  }
  L = {}; hasResult = false; resultVal = null;
  curHl = null; curErr = false; curLine = null; curFrame = null; curFrom = null; intro = false;
  runner.start(conv().ops[key].gen(S, L, arg));
  if (!settings.code.value) {
    runner.runAll();            // code hidden: show only the outcome
    return;
  }
  runner.advance();
  runner.schedule();
}

runner.onStep = (st) => {
  curLine = st.line;
  curFrame = st.frame || null;
  curFrom = st.from || null;
  curMsg = st.msg;
  curHl = st.hl === undefined ? null : st.hl;
  curErr = !!st.error;
  if (st.error) shake();
  render();
};

runner.onFinish = (v) => {
  curLine = null; curHl = null; curFrame = null; curFrom = null;
  curMsg = v.msg || 'Done.';
  curErr = !!v.error;
  if ('ret' in v) { hasResult = true; resultVal = v.ret; }
  if (v.error) shake();
  render();
};

/* ---------- events ---------- */
$('#next').addEventListener('click', () => runner.advance());
$('#skip').addEventListener('click', () => runner.runAll());
$('#reset').addEventListener('click', resetState);
$('#val').addEventListener('keydown', (e) => { if (e.key === 'Enter') startOp(struct.valueOp); });

$$('[data-mode]').forEach((b) => b.addEventListener('click', () => {
  $$('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  runner.setMode(b.dataset.mode);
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
  if (e.key !== 'ArrowRight') return;
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'select') return;
  if (runner.running && runner.mode === 'step') { e.preventDefault(); runner.advance(); }
});

/* ---------- choosing a structure ---------- */
function setStructure(dsId, implId) {
  runner.stop();
  group = structures[dsId];
  const ids = Object.keys(group.implementations);
  implSetting = implementation(dsId, ids, group.defaultImpl);
  if (implId && !implSetting.locked) implSetting = { value: implId, locked: false };
  struct = group.implementations[implSetting.value];
  viewOp = struct.opOrder[0];
  view = struct.createView($('#stage'));

  $('#h-ds').textContent = struct.title;
  $('#pointerLabel').textContent = struct.pointerLabel;
  $('#reset').textContent = struct.clearLabel;
  $('#val').setAttribute('aria-label', 'Value to ' + struct.valueOp);
  $('#pointer').value = settings[struct.pointerKey].value;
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

  const ops = $('#opBtns');
  ops.innerHTML = '';
  struct.opOrder.forEach((k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.dataset.op = k;
    b.textContent = struct.opMeta[k].label;
    b.addEventListener('click', () => startOp(k));
    ops.appendChild(b);
  });
  resetState();
}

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

function applyZoom(z) {
  document.documentElement.style.zoom = z === '100' ? '' : String(Number(z) / 100);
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
