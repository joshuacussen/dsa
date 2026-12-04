/* The circular queue in an array: one entry per convention for what rear points to.
   It keeps a length attribute (how many items it holds) to tell full from empty. */

import { lastItem } from './queue-last-item.js';
import { nextFree } from './queue-next-free.js';
import { OP_ORDER, OP_META } from './queue-shared.js';
import { QueueView } from '../queue-view.js';

export const queue = {
  id: 'circular',
  label: 'Circular (array)',
  title: 'Circular queue',
  noun: 'queue',
  pointerKey: 'rear',
  pointerLabel: 'rear points to',
  clearLabel: 'Clear queue',
  valueOp: 'enqueue',
  opOrder: OP_ORDER,
  opMeta: OP_META,
  conventions: { 'last-item': lastItem, 'next-free': nextFree },
  createView: (stage) => new QueueView(stage, { circular: true }),
  vars: (S) => [['front', S.front], ['rear', S.rear], ['length', S.length], ['max_size', S.size]]
};
