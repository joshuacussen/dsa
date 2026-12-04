/* Stack where top is the index of the next free slot (0 when empty, max_size when full).
   Push: store, then move top up. Pop: move top down, then read.
   Errors are raised as exceptions, so the operation stops at that line. */

import { OP_META, makeSetup, RAISE } from './stack-shared.js';
import { call } from './call.js';

const lines = {
  push: [
    { id: 'if',    ind: 1, py: 'if {is_full}():', ocr: 'if isFull() then' },
    { id: 'raise', ind: 2, ...RAISE('Stack overflow') },
    { id: 'endif', ind: 1, py: null,                       ocr: 'endif' },
    { id: 'set',   ind: 1, py: '{items}[{top}] = value',   ocr: '{items}[{top}] = value' },
    { id: 'inc',   ind: 1, py: '{top} = {top} + 1',        ocr: '{top} = {top} + 1' }
  ],
  pop: [
    { id: 'if',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
    { id: 'raise', ind: 2, ...RAISE('Stack underflow') },
    { id: 'endif', ind: 1, py: null,                       ocr: 'endif' },
    { id: 'dec',   ind: 1, py: '{top} = {top} - 1',        ocr: '{top} = {top} - 1' },
    { id: 'read',  ind: 1, py: 'value = {items}[{top}]',   ocr: 'value = {items}[{top}]' },
    { id: 'ret',   ind: 1, py: 'return value',             ocr: 'return value' }
  ],
  peek: [
    { id: 'if',    ind: 1, py: 'if {is_empty}():', ocr: 'if isEmpty() then' },
    { id: 'raise', ind: 2, ...RAISE('Stack is empty') },
    { id: 'endif', ind: 1, py: null,                       ocr: 'endif' },
    { id: 'ret',   ind: 1, py: 'return {items}[{top} - 1]', ocr: 'return {items}[{top} - 1]' }
  ],
  isEmpty: [
    { id: 'ret',   ind: 1, py: 'return {top} == 0',        ocr: 'return {top} == 0' }
  ],
  isFull: [
    { id: 'ret',   ind: 1, py: 'return {top} == {max_size}',   ocr: 'return {top} == maxSize' }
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
  yield { line: 'set', msg: `Store ${v} in items[${S.top}], the next free slot.` };
  S.items[S.top] = v; S.writing = true;
  yield { line: 'inc', msg: `Move top up one place, from ${S.top} to ${S.top + 1}, so it points at the next free slot again.` };
  S.top++; S.writing = false;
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
  yield { line: 'dec', msg: `top points at the next free slot, so the item to remove is one below it. Move top down from ${S.top} to ${S.top - 1}.`, hl: S.top - 1 };
  S.top--;
  const v = S.items[S.top];
  yield { line: 'read', msg: `Copy items[${S.top}], which is ${v}, into value. It is still in the array, but it is no longer below top, so it no longer counts as part of the stack.`, hl: S.top };
  L.value = v;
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
  const v = S.items[S.top - 1];
  yield { line: 'ret', msg: `top points at the next free slot, so the top item is at index ${S.top - 1}, which is ${v}. top does not move, so the stack is unchanged.`, hl: S.top - 1 };
  return { msg: `The top item is ${v}. The stack is unchanged.`, ret: v };
}

function* isEmpty(S) {
  yield { line: 'def', msg: 'Call isEmpty(). It reports whether there is anything on the stack.' };
  const r = S.top === 0;
  yield { line: 'ret', msg: `top is ${S.top}. Is it 0? ${r ? 'Yes' : 'No'}, so the answer is ${r ? 'true' : 'false'}.` };
  return { msg: r ? 'The stack is empty.' : 'The stack is not empty.', ret: r };
}

function* isFull(S) {
  yield { line: 'def', msg: 'Call isFull(). It reports whether there is any room left.' };
  const r = S.top === S.size;
  yield { line: 'ret', msg: `top is ${S.top} and max_size is ${S.size}. Are they equal? ${r ? 'Yes' : 'No'}, so the answer is ${r ? 'true' : 'false'}.` };
  return { msg: r ? 'The stack is full.' : 'The stack has room.', ret: r };
}

export const nextFree = {
  id: 'next-free',
  init(size) {
    return { size, items: new Array(size).fill(null), top: 0, writing: false };
  },
  slot(S, i) {
    const v = S.items[i];
    if (S.writing && i === S.top) return { kind: 'pending', text: String(v) };
    if (i < S.top) return { kind: 'live', text: v === null ? '' : String(v) };
    if (v !== null) return { kind: 'ghost', text: String(v) };
    return { kind: 'empty', text: '' };
  },
  setup: makeSetup(0),
  ops: {
    push:    { ...OP_META.push,    lines: lines.push,    gen: push },
    pop:     { ...OP_META.pop,     lines: lines.pop,     gen: pop },
    peek:    { ...OP_META.peek,    lines: lines.peek,    gen: peek },
    isEmpty: { ...OP_META.isEmpty, lines: lines.isEmpty, gen: isEmpty },
    isFull:  { ...OP_META.isFull,  lines: lines.isFull,  gen: isFull }
  }
};
