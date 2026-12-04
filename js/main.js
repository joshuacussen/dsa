import { settings, update } from './settings.js';
import { stack, OP_ORDER, OP_META } from './structures/stack.js';
import { Runner } from './engine.js';
import { StackView } from './stack-view.js';
import { listing, renderListing, setActive, formatValue } from './code-view.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

const INTRO_CODE = 'Choose an operation. In step mode you move through the code one line at a time.';
const INTRO_PLAY = 'Try the operations and watch how the stack behaves.';

const runner = new Runner();
const view = new StackView({ stack: $('#stack'), floor: $('#floor'), ceiling: $('#ceiling'), legend: $('#legend') });

let size = 6;
let S = null;               // the stack's state
let L = {};                 // local variables of the running operation
let viewOp = 'push';        // which listing the code panel shows
let curLine = null, curMsg = '', curErr = false, curHl = null;
let hasResult = false, resultVal = null;
let intro = true;

const conv = () => stack.conventions[settings.top.value];
const lang = () => settings.lang.value;
const style = () => settings.style.value;

/* ---------- code panel ---------- */
function buildCode() {
  const c = conv();
  const lines = viewOp === 'setup'
    ? c.setup(lang(), style(), size)
    : listing(c.ops[viewOp], lang(), style());
  renderListing($('#code'), lines, lang());

  const tabs = $('#tabs');
  tabs.innerHTML = '';
  [...OP_ORDER, 'setup'].forEach((k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.view = k;
    b.textContent = k === 'setup' ? 'setup' : OP_META[k].name[lang()] + '()';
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
  msg.textContent = intro ? (showCode ? INTRO_CODE : INTRO_PLAY) : curMsg;
  msg.classList.toggle('err', !intro && curErr);

  const vars = $('#vars');
  vars.innerHTML = '';
  const add = (text, cls) => {
    const c = document.createElement('span');
    c.className = 'chip' + (cls ? ' ' + cls : '');
    c.textContent = text;
    vars.appendChild(c);
  };
  add('top = ' + S.top);
  add('size = ' + S.size);
  if (showCode) Object.keys(L).forEach((k) => add(k + ' = ' + formatValue(L[k], lang())));
  if (hasResult) add('returned: ' + formatValue(resultVal, lang()), 'ret');

  setActive($('#code'), showCode ? curLine : null);

  const running = runner.running;
  $$('[data-op]').forEach((b) => (b.disabled = running));
  $('#val').disabled = running;
  $('#size').disabled = running;
  $('#pointer').disabled = running;
  $('#next').disabled = !(running && runner.mode === 'step');
  $('#skip').disabled = !running;
  $$('#tabs button').forEach((b) => (b.disabled = running));
}

function applyVisibility() {
  const showCode = settings.code.value;
  $('#codeCard').hidden = !showCode;
  $('#steps').hidden = !showCode;
  $('#grid').classList.toggle('no-code', !showCode);
  $('#showCodeWrap').hidden = settings.code.locked;
  $('#showCode').checked = showCode;
  $('#pointerWrap').hidden = settings.top.locked;
  $('#langSeg').hidden = settings.lang.locked;
  $('#styleSeg').hidden = settings.style.locked;
  document.body.classList.toggle('no-vars', !settings.vars);
}

/* ---------- running operations ---------- */
function resetStack() {
  runner.stop();
  S = conv().init(size);
  L = {};
  hasResult = false; resultVal = null;
  curLine = null; curHl = null; curErr = false; curMsg = '';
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
  if (key === 'push') {
    const raw = $('#val').value.trim();
    arg = raw === '' ? String(Math.floor(Math.random() * 99) + 1) : raw;
    $('#val').value = '';
  }
  L = {}; hasResult = false; resultVal = null;
  curHl = null; curErr = false; curLine = null; intro = false;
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
  curMsg = st.msg;
  curHl = st.hl === undefined ? null : st.hl;
  curErr = !!st.error;
  if (st.error) shake();
  render();
};

runner.onFinish = (v) => {
  curLine = null; curHl = null;
  curMsg = v.msg || 'Done.';
  curErr = !!v.error;
  if ('ret' in v) { hasResult = true; resultVal = v.ret; }
  if (v.error) shake();
  render();
};

/* ---------- events ---------- */
$('#next').addEventListener('click', () => runner.advance());
$('#skip').addEventListener('click', () => runner.runAll());
$('#reset').addEventListener('click', resetStack);
$('#val').addEventListener('keydown', (e) => { if (e.key === 'Enter') startOp('push'); });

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

$('#pointer').addEventListener('change', (e) => { update('top', e.target.value); resetStack(); });
$('#size').addEventListener('change', (e) => { size = Number(e.target.value); resetStack(); });

$('#showCode').addEventListener('change', (e) => {
  update('code', e.target.checked);
  if (!e.target.checked) runner.runAll();   // finish any run quietly
  applyVisibility();
  render();
});

$('#theme').addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('theme', t); } catch (e) { /* ignore */ }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowRight') return;
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'select') return;
  if (runner.running && runner.mode === 'step') { e.preventDefault(); runner.advance(); }
});

/* ---------- init ---------- */
(function init() {
  const ops = $('#ops');
  OP_ORDER.forEach((k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn' + (k === 'push' ? ' primary' : '');
    b.dataset.op = k;
    b.textContent = OP_META[k].label;
    b.addEventListener('click', () => startOp(k));
    ops.appendChild(b);
  });

  const sel = $('#size');
  for (let n = 3; n <= 8; n++) {
    const o = document.createElement('option');
    o.value = n; o.textContent = n;
    if (n === size) o.selected = true;
    sel.appendChild(o);
  }
  $('#pointer').value = settings.top.value;
  runner.delay = 1300 - Number($('#speed').value) * 110;

  applyVisibility();
  resetStack();
})();
