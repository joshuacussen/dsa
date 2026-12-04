/* The stack: one entry per pointer convention. To add another variant, write a new
   file with the same shape as stack-last-item.js and register it here.

   Everything main.js needs to know about a structure lives on this object, so adding a
   structure means adding a descriptor like this one (see index.js). */

import { lastItem } from './stack-last-item.js';
import { nextFree } from './stack-next-free.js';
import { OP_ORDER, OP_META } from './stack-shared.js';
import { StackView } from '../stack-view.js';

export { OP_ORDER, OP_META };

export const stack = {
  id: 'array',
  label: 'Array',
  title: 'Array-based stack',
  noun: 'stack',
  pointerKey: 'top',                 // which setting (and URL option) picks the convention
  pointerLabel: 'top points to',
  clearLabel: 'Clear stack',
  valueOp: 'push',                   // the operation that takes a value
  opOrder: OP_ORDER,
  opMeta: OP_META,
  conventions: { 'last-item': lastItem, 'next-free': nextFree },
  createView: (stage) => new StackView(stage),
  vars: (S) => [['top', S.top], ['max_size', S.size]]
};
