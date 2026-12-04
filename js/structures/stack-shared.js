/* Things every stack convention has in common: which operations exist, how they are
   named in each language, and the "setup" listing. */

export const OP_ORDER = ['push', 'pop', 'peek', 'isEmpty', 'isFull'];

export const OP_META = {
  push:    { label: 'Push',      name: { py: 'push',     ocr: 'push' },    kind: 'procedure', params: ['value'], assigns: ['top'] },
  pop:     { label: 'Pop',       name: { py: 'pop',      ocr: 'pop' },     kind: 'function',  params: [],        locals: ['value'], assigns: ['top'] },
  peek:    { label: 'Peek',      name: { py: 'peek',     ocr: 'peek' },    kind: 'function',  params: [],        assigns: [] },
  isEmpty: { label: 'Is empty?', name: { py: 'is_empty', ocr: 'isEmpty' }, kind: 'function',  params: [],        assigns: [] },
  isFull:  { label: 'Is full?',  name: { py: 'is_full',  ocr: 'isFull' },  kind: 'function',  params: [],        assigns: [] }
};

/** The line that signals an error. OCR's reference language has no exception syntax,
 *  so the ERL listing uses `throw`; change the text here to change it everywhere. */
export const RAISE = (message) => ({
  py: `raise Exception("${message}")`,
  ocr: `throw "${message}"`
});

/** Builds the "setup" listing for a convention. `start` is the starting value of top. */
export function makeSetup(start) {
  return function setup(lang, style, n) {
    if (lang === 'py' && style === 'oop') {
      return [
        { ind: 0, text: 'class Stack:' },
        { ind: 1, text: 'def __init__(self, max_size):' },
        { ind: 2, text: 'self.max_size = max_size' },
        { ind: 2, text: 'self.items = [None] * max_size' },
        { ind: 2, text: `self.top = ${start}` },
        { ind: 0, text: `my_stack = Stack(${n})` }
      ];
    }
    if (lang === 'py') {
      return [
        { ind: 0, text: `max_size = ${n}` },
        { ind: 0, text: 'items = [None] * max_size' },
        { ind: 0, text: `top = ${start}` }
      ];
    }
    if (style === 'oop') {
      return [
        { ind: 0, text: 'class Stack' },
        { ind: 1, text: `private array items[${n}]` },
        { ind: 1, text: 'private top' },
        { ind: 1, text: 'private maxSize' },
        { ind: 1, text: 'public procedure new()' },
        { ind: 2, text: `maxSize = ${n}` },
        { ind: 2, text: `top = ${start}` },
        { ind: 1, text: 'endprocedure' },
        { ind: 0, text: 'endclass' },
        { ind: 0, text: 'myStack = new Stack()' }
      ];
    }
    return [
      { ind: 0, text: `global maxSize = ${n}` },
      { ind: 0, text: `global array items[${n}]` },
      { ind: 0, text: `global top = ${start}` }
    ];
  };
}
