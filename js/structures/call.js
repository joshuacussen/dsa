/* Lets one operation call another, such as pop() calling isEmpty(), or a function calling itself.

   The callee's generator is run to the end, and each of its steps is passed on tagged with the
   callee's key (`frame`), the caller's line it was called from (`from`) and the values passed in
   (`args`), so the code view can show both listings at once. Use it as:

     const empty = yield* call('if', 'isEmpty', isEmpty(S));
     yield* call('left', 'inOrder', inOrder(S, child), [ref(S, child)]);

   Calls can nest (recursion). `frames` lists every call that is open, outermost first, as
   { frame, from, args }; `frame`, `from` and `args` on a step are those of the innermost one.

   It evaluates to whatever the callee returned (its `ret`). */

export function* call(from, frame, gen, args = []) {
  for (;;) {
    const r = gen.next();
    if (r.done) return r.value.ret;
    const frames = [{ frame, from, args }, ...(r.value.frames || [])];
    const inner = frames[frames.length - 1];
    yield { ...r.value, frames, frame: inner.frame, from: inner.from, args: inner.args };
  }
}
