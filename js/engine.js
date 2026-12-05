/* Runs an operation (a generator) one step at a time, or automatically, or all at once.

   A generator yields BEFORE each line runs, so the line being shown is the next one
   to execute. When it finishes, its return value describes the outcome. If the code being shown
   raises an exception (a Raised thrown from any depth of calls), the operation ends there, with
   { msg, error: true, raised } as its outcome. */

import { Raised } from './structures/call.js';

export class Runner {
  constructor() {
    this.gen = null;
    this.timer = null;
    this.steps = 0;       // how many steps the current operation has taken
    this.finished = false;
    this.mode = 'step';   // 'step' or 'auto'
    this.delay = 800;     // ms between steps in auto mode
    this.onStep = () => {};
    this.onFinish = () => {};
  }

  get running() { return this.gen !== null; }

  start(gen) {
    this.stop();
    this.gen = gen;
    this.steps = 0;
    this.finished = false;
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = null;
    this.gen = null;
  }

  /** The generator's next step, with an exception raised by the code turned into the end of the operation. */
  next() {
    try {
      return this.gen.next();
    } catch (e) {
      if (!(e instanceof Raised)) throw e;
      return { done: true, value: { msg: e.msg, error: true, raised: e.exception } };
    }
  }

  advance(silent = false) {
    if (!this.gen) return;
    const r = this.next();
    if (r.done) {
      this.stop();
      this.finished = true;
      this.onFinish(r.value || {});
    } else {
      this.steps++;
      if (!silent) this.onStep(r.value);
    }
  }

  /** Step without showing anything until a step passes `test` (that one is shown) or the operation finishes.
      Step over uses it to run a whole call. */
  advanceUntil(test) {
    let guard = 200000;
    while (this.gen && guard-- > 0) {
      const r = this.next();
      if (r.done) {
        this.stop();
        this.finished = true;
        this.onFinish(r.value || {});
        return;
      }
      this.steps++;
      if (test(r.value)) { this.onStep(r.value); return; }
    }
  }

  /** Finish the current operation without showing the steps. */
  runAll() {
    let guard = 200000;      // only a guard against a loop that never ends (a matrix traversal takes thousands of steps)
    while (this.gen && guard-- > 0) this.advance(true);
  }

  schedule() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.gen || this.mode !== 'auto') return;
    this.timer = setTimeout(() => { this.advance(); this.schedule(); }, this.delay);
  }

  setMode(mode) {
    this.mode = mode;
    this.schedule();
  }
}
