/* The stack: one entry per pointer convention. To add another variant, write a new
   file with the same shape as stack-last-item.js and register it here. */

import { lastItem } from './stack-last-item.js';
import { nextFree } from './stack-next-free.js';

export { OP_ORDER, OP_META } from './stack-shared.js';

export const stack = {
  title: 'Array-based stack',
  conventions: {
    'last-item': lastItem,
    'next-free': nextFree
  }
};
