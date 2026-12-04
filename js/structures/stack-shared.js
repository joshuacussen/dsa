/* Things every stack convention has in common: which operations exist, how they are
   named in each language, and the "setup" listing. */

export const OP_ORDER = ['push', 'pop', 'peek', 'isEmpty', 'isFull'];

export const OP_META = {
  push:    { label: 'Push',      name: { py: 'push',     ocr: 'push' },    kind: 'procedure', params: ['value'], assignsTop: true },
  pop:     { label: 'Pop',       name: { py: 'pop',      ocr: 'pop' },     kind: 'function',  params: [],        assignsTop: true },
  peek:    { label: 'Peek',      name: { py: 'peek',     ocr: 'peek' },    kind: 'function',  params: [],        assignsTop: false },
  isEmpty: { label: 'Is empty?', name: { py: 'is_empty', ocr: 'isEmpty' }, kind: 'function',  params: [],        assignsTop: false },
  isFull:  { label: 'Is full?',  name: { py: 'is_full',  ocr: 'isFull' },  kind: 'function',  params: [],        assignsTop: false }
};

/** The line that signals an error. OCR's reference language has no exception syntax,
 *  so the pseudocode uses `throw`; change the text here to change it everywhere. */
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
        { ind: 1, text: 'def __init__(self, size):' },
        { ind: 2, text: 'self.size = size' },
        { ind: 2, text: 'self.items = [None] * size' },
        { ind: 2, text: `self.top = ${start}` },
        { ind: 0, text: `my_stack = Stack(${n})` }
      ];
    }
    if (lang === 'py') {
      return [
        { ind: 0, text: `size = ${n}` },
        { ind: 0, text: 'items = [None] * size' },
        { ind: 0, text: `top = ${start}` }
      ];
    }
    if (style === 'oop') {
      return [
        { ind: 0, text: 'class Stack' },
        { ind: 1, text: `private array items[${n}]` },
        { ind: 1, text: 'private top' },
        { ind: 1, text: 'private size' },
        { ind: 1, text: 'public procedure new()' },
        { ind: 2, text: `size = ${n}` },
        { ind: 2, text: `top = ${start}` },
        { ind: 1, text: 'endprocedure' },
        { ind: 0, text: 'endclass' },
        { ind: 0, text: 'myStack = new Stack()' }
      ];
    }
    return [
      { ind: 0, text: `global size = ${n}` },
      { ind: 0, text: `global array items[${n}]` },
      { ind: 0, text: `global top = ${start}` }
    ];
  };
}
