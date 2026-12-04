/* The circular queue: one entry per convention for what rear points to. */

import { lastItem } from './queue-last-item.js';
import { nextFree } from './queue-next-free.js';
import { OP_ORDER, OP_META } from './queue-shared.js';
import { QueueView } from '../queue-view.js';

export const queue = {
  id: 'queue',
  nav: 'Queue',
  title: 'Circular queue',
  noun: 'queue',
  pointerKey: 'rear',
  pointerLabel: 'rear points to',
  clearLabel: 'Clear queue',
  valueOp: 'enqueue',
  opOrder: OP_ORDER,
  opMeta: OP_META,
  conventions: { 'last-item': lastItem, 'next-free': nextFree },
  createView: (stage) => new QueueView(stage),
  vars: (S) => [['front', S.front], ['rear', S.rear], ['length', S.length], ['size', S.size]]
};
