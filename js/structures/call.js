/* Lets one operation call another, such as pop() calling isEmpty().

   The callee's generator is run to the end, and each of its steps is passed on tagged with
   the callee's key (`frame`) and the caller's line it was called from (`from`), so the code
   view can show both listings at once. Use it as:

     const empty = yield* call('if', 'isEmpty', isEmpty(S));
   `args` are the values passed in (shown on the call stack and in the watch window).

   It evaluates to whatever the callee returned (its `ret`). */

export function* call(from, frame, gen, args = []) {
  for (;;) {
    const r = gen.next();
    if (r.done) return r.value.ret;
    yield { ...r.value, frame, from, args };
  }
}
