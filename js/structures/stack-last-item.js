/* Stack where top is the index of the most recent item (-1 when empty).
   Push: move top up, then store. Pop: read, then move top down.
   Errors are raised as exceptions, so the operation stops at that line. */

import { OP_META, makeSetup, RAISE } from './stack-shared.js';
import { call } from './call.js';

const lines = {
  push: [
    { id: 'if',    ind: 1, py: 'if {is_full}():', ocr: 'if isFull() then' },
    { id: 'raise', ind: 2, ...RAISE('Stack overflow') },
    { id: 'endif', ind: 1, py: null,                       ocr: 'endif' },
    { id: 'inc',   ind: 1, py: '{top} = {top} + 1',        ocr: '{top} = {top} + 1' },
    { id: 'set',   ind: 1, py: '{items}[{top}] = value',   ocr: '{items}[{top}] = value' }
  ],
  pop: [
    { id: 'if',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
    { id: 'raise', ind: 2, ...RAISE('Stack underflow') },
    { id: 'endif', ind: 1, py: null,                       ocr: 'endif' },
    { id: 'read',  ind: 1, py: 'value = {items}[{top}]',   ocr: 'value = {items}[{top}]' },
    { id: 'dec',   ind: 1, py: '{top} = {top} - 1',        ocr: '{top} = {top} - 1' },
    { id: 'ret',   ind: 1, py: 'return value',             ocr: 'return value' }
  ],
  peek: [
    { id: 'if',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
    { id: 'raise', ind: 2, ...RAISE('Stack is empty') },
    { id: 'endif', ind: 1, py: null,                       ocr: 'endif' },
    { id: 'ret',   ind: 1, py: 'return {items}[{top}]',    ocr: 'return {items}[{top}]' }
  ],
  isEmpty: [
    { id: 'ret',   ind: 1, py: 'return {top} == -1',            ocr: 'return {top} == -1' }
  ],
  isFull: [
    { id: 'ret',   ind: 1, py: 'return {top} == {max_size} - 1',    ocr: 'return {top} == maxSize - 1' }
  ]
};

function* push(S, L, v) {
  L.value = v;
  yield { line: 'def', msg: `Call push(${v}). We want to put ${v} on top of the stack.` };
  yield { line: 'if', msg: 'First ask whether the stack is full, by calling isFull().' };
  const full = yield* call('if', 'isFull', isFull(S));
  yield { line: 'if', msg: `isFull() gave back ${full ? 'true' : 'false'}, so the stack is ${full ? 'full' : 'not full'}.` };
  if (full) {
    yield { line: 'raise', msg: 'The stack is full, so there is no room. An exception is raised and push stops here. Nothing changes.', error: true };
    return { msg: 'Exception: Stack overflow', error: true };
  }
  yield { line: 'inc', msg: `Move the top pointer up one place, from ${S.top} to ${S.top + 1}.` };
  S.top++; S.writing = true;
  yield { line: 'set', msg: `Store ${v} in items[${S.top}], the slot top now points to.` };
  S.items[S.top] = v; S.writing = false;
  return { msg: `Pushed ${v}.` };
}

function* pop(S, L) {
  yield { line: 'def', msg: 'Call pop(). We want to remove the top item and give it back.' };
  yield { line: 'if', msg: 'First ask whether the stack is empty, by calling isEmpty().' };
  const empty = yield* call('if', 'isEmpty', isEmpty(S));
  yield { line: 'if', msg: `isEmpty() gave back ${empty ? 'true' : 'false'}, so the stack is ${empty ? 'empty' : 'not empty'}.` };
  if (empty) {
    yield { line: 'raise', msg: 'There is nothing to remove. An exception is raised and pop stops here, so nothing is returned.', error: true };
    return { msg: 'Exception: Stack underflow', error: true };
  }
  const v = S.items[S.top];
  yield { line: 'read', msg: `Copy the top item, items[${S.top}] which is ${v}, into value.`, hl: S.top };
  L.value = v;
  yield { line: 'dec', msg: `Move top down one place, from ${S.top} to ${S.top - 1}. ${v} is still in the array, but it is above top so it no longer counts as part of the stack.`, hl: S.top };
  S.top--;
  yield { line: 'ret', msg: `Return ${v}.` };
  return { msg: `Popped ${v}.`, ret: v };
}

function* peek(S) {
  yield { line: 'def', msg: 'Call peek(). We want to look at the top item without removing it.' };
  yield { line: 'if', msg: 'First ask whether the stack is empty, by calling isEmpty().' };
  const empty = yield* call('if', 'isEmpty', isEmpty(S));
  yield { line: 'if', msg: `isEmpty() gave back ${empty ? 'true' : 'false'}, so the stack is ${empty ? 'empty' : 'not empty'}.` };
  if (empty) {
    yield { line: 'raise', msg: 'There is nothing to look at. An exception is raised and peek stops here, so nothing is returned.', error: true };
    return { msg: 'Exception: Stack is empty', error: true };
  }
  const v = S.items[S.top];
  yield { line: 'ret', msg: `Return items[${S.top}], which is ${v}. top does not move, so the stack is unchanged.`, hl: S.top };
  return { msg: `The top item is ${v}. The stack is unchanged.`, ret: v };
}

function* isEmpty(S) {
  yield { line: 'def', msg: 'Call isEmpty(). It reports whether there is anything on the stack.' };
  const r = S.top === -1;
  yield { line: 'ret', msg: `top is ${S.top}. Is it -1? ${r ? 'Yes' : 'No'}, so the answer is ${r ? 'true' : 'false'}.` };
  return { msg: r ? 'The stack is empty.' : 'The stack is not empty.', ret: r };
}

function* isFull(S) {
  yield { line: 'def', msg: 'Call isFull(). It reports whether there is any room left.' };
  const r = S.top === S.size - 1;
  yield { line: 'ret', msg: `top is ${S.top} and max_size - 1 is ${S.size - 1}. Are they equal? ${r ? 'Yes' : 'No'}, so the answer is ${r ? 'true' : 'false'}.` };
  return { msg: r ? 'The stack is full.' : 'The stack has room.', ret: r };
}

export const lastItem = {
  id: 'last-item',
  init(size) {
    return { size, items: new Array(size).fill(null), top: -1, writing: false };
  },
  slot(S, i) {
    const v = S.items[i];
    if (S.writing && i === S.top) return { kind: 'pending', text: '...' };
    if (i <= S.top) return { kind: 'live', text: v === null ? '' : String(v) };
    if (v !== null) return { kind: 'ghost', text: String(v) };
    return { kind: 'empty', text: '' };
  },
  setup: makeSetup(-1),
  ops: {
    push:    { ...OP_META.push,    lines: lines.push,    gen: push },
    pop:     { ...OP_META.pop,     lines: lines.pop,     gen: pop },
    peek:    { ...OP_META.peek,    lines: lines.peek,    gen: peek },
    isEmpty: { ...OP_META.isEmpty, lines: lines.isEmpty, gen: isEmpty },
    isFull:  { ...OP_META.isFull,  lines: lines.isFull,  gen: isFull }
  }
};
