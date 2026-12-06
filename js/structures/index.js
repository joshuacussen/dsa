/* Every structure the visualiser knows about, in navigation order.

   Three levels: a structure (stack, queue) has implementations (array, circular, linear ...),
   and an implementation has conventions (what a pointer points to, and so on).
   Each implementation is a descriptor like the ones in stack.js and queue.js. */

import { stack } from './stack.js';
import { linkedStack } from './linked-stack.js';
import { queue } from './queue.js';
import { linearQueue } from './linear-queue.js';
import { linkedQueue } from './linked-queue.js';
import { linkedList } from './linked-list.js';
import { linkedListArray } from './linked-list-array.js';
import { hashProbing } from './hash-probing.js';
import { hashChaining } from './hash-chaining.js';
import { graphList, graphMatrix, graphObjects } from './graph.js';
import { binaryTree } from './binary-tree.js';
import { binaryTreeArray } from './binary-tree-array.js';
import { binaryTreeMatrix } from './binary-tree-matrix.js';

export const structures = {
  stack: { id: 'stack', nav: 'Stack', defaultImpl: 'array', implementations: { array: stack, linked: linkedStack } },
  queue: { id: 'queue', nav: 'Queue', defaultImpl: 'linear', implementations: { linear: linearQueue, circular: queue, linked: linkedQueue } },
  list: { id: 'list', nav: 'Linked list', defaultImpl: 'linked', implementations: { linked: linkedList, array: linkedListArray } },
  hash: { id: 'hash', nav: 'Hash table', defaultImpl: 'probing', implementations: { probing: hashProbing, chaining: hashChaining } },
  graph: { id: 'graph', nav: 'Graph', defaultImpl: 'adjlist', implementations: { adjlist: graphList, adjmatrix: graphMatrix, objects: graphObjects } },
  tree: { id: 'tree', nav: 'Binary tree', defaultImpl: 'bst', implementations: { bst: binaryTree, bstarray: binaryTreeArray, bstmatrix: binaryTreeMatrix } }
};
export const STRUCTURE_IDS = Object.keys(structures);

/** The convention an implementation uses, given a function that reads settings by key. */
export const conventionFor = (impl, get) =>
  impl.convention ? impl.convention(get) : impl.conventions[get(impl.pointerKey)];

/** Every implementation as a flat list, each tagged with its structure (used by the tests). */
export function allImplementations() {
  return STRUCTURE_IDS.flatMap((ds) =>
    Object.values(structures[ds].implementations).map((impl) => ({ ds, key: `${ds}/${impl.id}`, impl })));
}
