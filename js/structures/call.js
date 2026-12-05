/* Lets one operation call another, such as pop() calling isEmpty(), or a function calling itself.

   The callee's generator is run to the end, and each of its steps is passed on tagged with the
   callee's key (`frame`), the caller's line it was called from (`from`), the values passed in
   (`args`) and the callee's own local variables (`locals`), so the code view can show both
   listings at once and the watch window can show the callee's variables. Use it as:

     const empty = yield* call('if', 'isEmpty', isEmpty(S));
     yield* call('left', 'inOrder', inOrder(S, child), [ref(S, child)]);
     yield* call('grow', 'grow', (L) => grow(S, L));        // the callee gets its own locals object

   Pass a function instead of a generator when the callee has local variables: it is given a new,
   empty object for them (never the caller's), which travels with the frame.

   Calls can nest (recursion). `frames` lists every call that is open, outermost first, as
   { frame, from, args, locals }; `frame`, `from` and `args` on a step are those of the innermost one.

   It evaluates to whatever the callee returned (its `ret`).

   Exceptions: a callee raises by yielding its error step (on its `raise` line) and then
   `throw raise(...)`. Nothing catches it here, so it unwinds every open call, as an exception does,
   and the Runner finishes the operation with the error (see Runner.advance). */

export function* call(from, frame, gen, args = []) {
  const locals = {};
  const g = typeof gen === 'function' ? gen(locals) : gen;
  for (;;) {
    const r = g.next();
    if (r.done) return r.value.ret;
    const frames = [{ frame, from, args, locals }, ...(r.value.frames || [])];
    const inner = frames[frames.length - 1];
    yield { ...r.value, frames, frame: inner.frame, from: inner.from, args: inner.args };
  }
}

/** An exception raised by the code being shown (not a bug in the visualiser). */
export class Raised extends Error {
  /** `exception` is the text the code raises ("Tree too large"); `msg` is the message to show at the end. */
  constructor(exception, msg) {
    super(exception);
    this.exception = exception;
    this.msg = msg;
  }
}
export const raise = (exception, msg) => new Raised(exception, msg);
