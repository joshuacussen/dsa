/* Runs an operation (a generator) one step at a time, or automatically, or all at once.

   A generator yields BEFORE each line runs, so the line being shown is the next one
   to execute. When it finishes, its return value describes the outcome. */

export class Runner {
  constructor() {
    this.gen = null;
    this.timer = null;
    this.mode = 'step';   // 'step' or 'auto'
    this.delay = 800;     // ms between steps in auto mode
    this.onStep = () => {};
    this.onFinish = () => {};
  }

  get running() { return this.gen !== null; }

  start(gen) {
    this.stop();
    this.gen = gen;
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = null;
    this.gen = null;
  }

  advance(silent = false) {
    if (!this.gen) return;
    const r = this.gen.next();
    if (r.done) {
      this.stop();
      this.onFinish(r.value || {});
    } else if (!silent) {
      this.onStep(r.value);
    }
  }

  /** Finish the current operation without showing the steps. */
  runAll() {
    let guard = 200;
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
