/* Every structure the visualiser knows about, in navigation order. */

import { stack } from './stack.js';
import { queue } from './queue.js';

export const structures = { stack, queue };
export const STRUCTURE_IDS = Object.keys(structures);
