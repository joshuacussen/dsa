# DSA visualiser — project notes

Browser-based, interactive visualisations of data structures (and later algorithms), built by
Joshua, a secondary Computer Science teacher (OCR GCSE J277 and A Level H446, plus KS3), for his
own students and possibly a wider audience. Hosted on GitHub Pages, intended URL
`app.joshuacussen.com/dsa`.

## Ground rules

- **No build step.** Plain HTML, CSS and ES modules, so it deploys straight to GitHub Pages.
- **Serve over HTTP to test locally** (`python tools/serve.py`; plain `python -m http.server` can serve `.js` as text/plain on Windows). ES modules do not load from `file://`.
- **UK English** in all user-facing text and comments ("visualiser", "colour").
- Students may be asked to write these implementations themselves, so the **code view must be
  hideable** and hidden-code mode must not leak implementation details (see below).
- Use spaceless em-dashes in any prose written for Joshua, or avoid them.
- **No explainer captions** under or around the visuals ("front and rear only move forwards", "faded values are stale" and the like). Joshua dislikes them; never add them. State annotations (`top = -1 (empty)`) and step narration are fine.

## Current state

Array-based **stack**, **linked stack** and **linked queue** (object nodes with `data`/`next`, a `head` and, for the queue, a `tail`, drawn in the SVG stage; the implementation is called "Linked list"), **circular queue** and **linear queue**. A **binary search tree** (nav "Binary tree", `?ds=tree`) is built; the general "Tree" nav entry stays disabled.

Three levels: a *structure* (stack, queue) has *implementations* (queue: linear, circular), and an
implementation has *conventions*. The nav picks the structure, an Implementation selector picks the
implementation (hidden when there is only one, or fixed by `?impl=`). Each implementation is a
descriptor (`stack.js`, `queue.js`, `linear-queue.js`); `index.js` groups them.

Variants, all rendered from the same data:

- **Pointer convention** (changes behaviour): `last-item` (top = index of newest item, -1 empty) and
  `next-free` (top = index of next free slot, 0 empty). Push and pop do their steps in opposite
  orders, and the step-through follows the real order.
- **Style** (rendering only): OOP or procedural. Python OOP uses `self.`; procedural Python adds
  `global top` where `top` is assigned.
- **Language** (rendering only): Python or OCR ERL (Exam Reference Language; the URL value is still `ocr`, and `erl` is accepted too).
- Errors are **raised as exceptions** (`raise Exception("Stack overflow")`). OCR's reference
  language has no exception syntax, so the pseudocode uses `throw "Stack overflow"` (my invention;
  change it in `RAISE` in `js/structures/stack-shared.js`).

URL options (documented in README.md) fix a setting and hide its control, so a link can set a task:
`?top=`, `?style=`, `?lang=`, `?code=on|off`, `?vars=off`. Code is **hidden by default**; a "Show
code" checkbox reveals it and the step controls. With code hidden, operations run instantly and
messages describe outcomes only (for example "Pushed 7."), never the implementation.

## Architecture

- `index.html`, `css/style.css`
- `js/main.js` — wires the UI together
- `js/engine.js` — `Runner`: step, auto, or run-all over a generator; counts `steps` and `finished` so a position can be recreated
- `js/watch-view.js` — draws the watch window from blocks computed in `main.js` (`watchBlocks`)
- `js/structures/index.js` — registry: structure → implementations. Each implementation descriptor carries its title, ops, conventions, optional `options` and `convention(get)` (when several settings pick the convention), `createView` and `vars(S)`; `main.js` is structure-agnostic
- `js/svg-stage.js` — reusable SVG drawing area (`rect`, `text`, `line`, `arrow`, `group`, `fit`) that scales to its container; `js/linked-view.js` draws linked stacks and queues on it (`tail: true` adds the tail pointer; trees will reuse the stage)
- `js/stack-view.js`, `js/queue-view.js` — draw slots; ask the convention for `slot(S, i) -> {kind, text}`
- `js/code-view.js` — expands listing tokens (`{top}`, `{items}`, `{size}`), adds headers, colours code
- `js/settings.js` — URL params (lock a setting) and localStorage (remember it)
- `js/structures/stack*.js` — one file per convention, registered in `stack.js`

**How an operation is defined:** a listing (lines with ids, written once with tokens, with `py` and
`ocr` text) plus a generator `gen(S, L, arg)` that yields `{line, msg, hl?, error?}` *before* each
line runs (so the highlighted line is the next to execute) and changes state after the yield. It
returns `{msg, ret?, error?}`. Line ids link the listing to the generator.

## Watch window and stepping back

The watch window (`#watch`, under the visual; Joshua expects a show/hide toggle for it later) replaced
the variable chips. Blocks: attributes (`self.x` / `x` / camelCase in ERL), the running function's frame
with parameters and declared `locals` (op metadata, e.g. `locals: ['value']` on pop/dequeue; unassigned
ones read "not assigned yet"), a callee frame during a call, and Returned. Changes since the previous
step are highlighted with the old value (`noteChanges`). The **call stack** is its own card (`#stackCard`, header "Call stack" toggle, `?stack=on|off`): `stackFrames()` in `main.js` lists the running frames newest first (callee with "called from line N", then the operation with its argument, then Main program), drawn by `renderStack`. After an operation starts in code mode, focus moves to Step forward so Space/Enter steps with no mouse trip. Frames are the start of the recursion call-frame
stack planned for trees.

**Step back works by replay** (buttons "Step back" / "Step forward", arrow keys): `main.js` keeps a timeline `tl` of `{ key, arg, S0 }` (the operation, its
argument, and a `structuredClone` of the state it started from) and `at`. Any position is recreated by
`launch()` (clone S0, new generator) then silently advancing; `goTo(i, p)`, `goToEnd(i)`, `showInitial()`.
This **relies on operations being deterministic** (a logic test guards it): never use randomness or
external state inside a generator; pick random values before the operation starts (as `startOp` does).
Starting a new operation truncates the redo history. With code hidden, Back/Next act on whole operations
and never reveal steps.

## Layout

`.app` is up to 1600px wide. A grid holds the main column (`.main`: separate cards `#opsCard` operations and settings, `#stepCard` stepping, `#visualCard` the visualisation and message, `#watchCard` the watch window), a draggable divider (`#divider`, keyboard
accessible, 25%–75%, remembered in `dsv.split`) and the right column (`#side`: `#codeCard`, then `#stackCard` under it); below 860px it stacks in that order. A Zoom
control (`?zoom=`, CSS `zoom` on `<html>`) scales everything for projecting. The code and watch window text size is a
setting (header "Code size", `?codesize=s|m|l|xl`, CSS variable `--code-size`); an earlier automatic scaling
by container query was removed because Joshua did not like the size changing. The step controls are their own
card (`#stepCard`, labelled "Step back" / "Step forward"), in the main column under the operations; it is hidden with the code. Joshua uses it both
projected in lessons and on students' laptops/Chromebooks.

## Decisions for trees (agreed with Joshua, not built yet)

- Trees up to **five levels** (31 nodes) must fit (now seven; see Binary tree notes). Draw large structures (trees, linked lists) in a
  reusable **SVG stage** that scales to fit its container, with zoom/pan if needed; stack and queue
  keep their current HTML views.
- Recursive traversals need a **stack of call frames** (the current call panel shows one callee, so
  it will become a stack of frames that grows as the recursion goes deeper).
- Also show the tree's **array representation** alongside the tree.

## Next steps (Joshua's wishes)

1. Queue implementations still to build: linear **shuffle-down** (front fixed at 0, dequeue loops to
   move items left; needs loop lines and a loop variable in listings), and **linked** queues:
   head and tail pointers with object nodes (`node.next`), and an array-based linked list with a
   free list (A Level). Only the good linked design for now (no head-only version). Linked stacks
   too. A linked view needs nodes and arrows. Joshua says linked lists are A Level only.
   Possible extra circular variants (spare slot, or front + length with no rear) only if wanted;
   he teaches the length attribute (see below).
2. Trees and binary trees (insert, delete, pre/in/post-order traversal).
3. Searching and sorting algorithm visualisers later, hence the repo name.
4. Ideas not yet built: predict-then-reveal mode ("what will the stack look like after these
   operations?"), linked-list-based variants, per-structure drawing in a separate view file.
5. Views share an informal interface (`build(size)`, `render(S, convention, hl)`); trees will need a different one.
6. Queue is drawn as a row, not a ring; a ring view would suit the circular idea.

## Linked stack and queue notes

Shared pieces (node state, `prune`, `ref`, the Node constructor op and the Node class setup lines) are in `structures/linked-shared.js`. The linked queue (`linked-queue.js`) enqueues by building a node, then `if is_empty(): head = new_node else: tail.next = new_node`, then `tail = new_node`; dequeue moves head on and, if head is now empty, sets `tail = None` (a step that only runs for the last item). A new node waits on the second row just past the back, then joins the row when linked. `?impl=linked` alone picks the stack; use `?ds=queue&impl=linked` for the queue.

`structures/linked-stack.js`: no max size, so `bounded: false`, `noSize: true`, no `isFull`, and `pointerKey: null` (main.js hides the pointer and size controls for these). State is `{ head, nextId, nodes: {id: {id, data, next}}, fresh }`; `hl` passed to the view is a node id. A node not reachable from `head` is drawn on a second row: dashed while being built in a push, faded after a pop until the next push/pop (`prune`). Node references show in the watch window as `Node(7)`; empty is `None` / `null` (ERL uses lowercase `null`). Push calls the **Node constructor** as a call frame (`nodeInit` in the ops, no button; `ctor: true` makes the header `def __init__(self, data)` / `public procedure new(pData)` in every style; `ocrParams` gives ERL's `pData`). `call()` takes an `args` array that the call stack and watch window show (`__init__(4)`). Any new structure that creates objects should do the same. **Animation:** descriptors with `animates: true` get `render(S, conv, hl, { animate: ms })` on forward steps only (`animNext` / `jumping` in `main.js`; step back, redo and hidden-code never animate). The view remembers where nodes and arrows were drawn (`prev`) and tweens what moved (`SvgStage.tween`, `fit({defer})`); new things fade in. Header "Animate" toggle, `?anim=on|off`, off under `prefers-reduced-motion`; the duration is capped by the Speed slider. The stage keeps a fixed height (two rows reserved) so layout does not jump. `SvgStage.setView` sets the element's max width and aspect ratio from the viewBox, so a tween rescales smoothly (setting them to the final values up front made the drawing shrink and then grow); the linked views use `fit({ align: 'start' })` so the head never slides sideways, and tween from `settled`, the last target, not a half-finished frame. Generic logic tests use `arrayImplementations()`; the linked stack has its own tests.

## Testing

`npm test` runs `tests/logic.test.js` (generators vs a reference model, no browser) and
`tests/ui.test.js` (Playwright, asserting on chips, `#msg`, `.box` classes, `.ln.active`). Playwright
is loaded from `node_modules` or the global install. Add a case for each new structure/convention.

## Gotchas

- **Run `npm run stamp` after editing any file under `js/` or `css/`.** It rewrites the import map and `?v=` hashes in `index.html` (cache busting for GitHub Pages' ~10 minute cache). `npm test` fails if it is stale. Never edit that block by hand.

- Circular queue: Joshua teaches tracking the number of items in a `length` attribute, so that is the full/empty method used.
- Naming: the capacity is `max_size` in Python and `maxSize` in OCR ERL (Joshua's choice; `size` alone is no longer used in listings, messages or chips). The JS state field is still `S.size`, and the "Size" selector keeps its label. Variable chips switch to camelCase when OCR is selected.
- Linear queue has no `length`: empty is `rear < front` (last-item) or `front == rear` (next-free); full is rear at the end of the array even when slots behind `front` are free (drawn hatched, kind `wasted`). `empty=reset` puts both pointers back to the start when the queue empties.
- Operations call each other as step-through frames (`call()` in `structures/call.js`): pop, peek and dequeue call `is_empty()`, push and enqueue call `is_full()`; the callee's listing shows in a panel under the code.
- Circular queue state keeps a `live` array (drawing aid) so slots turn live/ghost at the right step; queue `length` distinguishes full from empty. OCR uses `MOD`, Python `%`.
- The code card is `hidden` but its listing is still in the DOM when code is off.

- GitHub Pages must be enabled manually (Settings → Pages → `main`, root).
- A step's highlighted line is the one *about to* run; state shown with it is the state before it runs.
- After a pop, the old value stays in the array and is drawn faded ("ghost"), deliberately.

## Binary tree notes

`structures/binary-tree.js` (descriptor `bst`) and `js/tree-view.js` (`TreeView` on the SVG stage). Ops: insert, search (iterative, with `while`), and recursive pre/in/post-order. State `{ root, nextId, nodes: {id: {id, data, left, right}}, fresh, output, visited }`. Layout uses fixed slots (children of index i at 2i+1 and 2i+2), so the array drawn underneath matches the tree. Depth is capped at **seven levels** (`MAX_DEPTH = 6`, was five); an insert below that raises an error step and the unplaced node is discarded. Nodes are laid out by in-order rank (one slot each, a row per level) rather than fixed binary slots, so a deep tree is only as wide as it has nodes; inserts and deletes can slide nodes along (animated), and the top row is kept free for a node still being built. **Recursion:** `call()` nests, so each step has `frames` (outermost first) plus the innermost `frame`/`from`/`args`; main.js keeps `curFrames` and the call stack card lists them. Traversal ops have `rootArg: true` (main.js passes `S.root`), and descriptors may supply `argText(S, key, a, lang)` for frame names such as `in_order(Node(50))`. **Delete** is iterative in both implementations: the node-object version tracks `parent`, swaps in the in-order successor when there are two children, then links the parent past the node (unlinked nodes are pruned by `start(S)` at the next operation); the array version keeps copying the smallest value on the right (or largest on the left) up into the slot until the end of the chain is a leaf, so nothing ever has to shift. A recursive delete is not built.

The tree has three implementations: `bstmatrix` ("Adjacency matrix", `binary-tree-matrix.js`) is described at the end of this section; `bst` ("OOP (node objects)") and `bstarray` (`binary-tree-array.js`, items at 2i+1 / 2i+2 in an array that **starts at 31 slots and grows** (2n+1, another level) through a `grow()` call frame, with a copy loop, when insert needs a slot past the end, up to 127 slots = seven levels, then `grow()` raises; `ArrayTreeView` adapts it to `TreeView`, traversal frames take an index, `rootStart` on the descriptor gives the starting argument). Each has recursive and **iterative** traversals (`preOrderIter` etc., a `Stack` object holding nodes or indices, shown in the watch window as `stack = [Node(50), ...]`). The listings assume a `Stack` class with push/pop/peek/is_empty. The two look different on purpose: `bst` draws node objects (left pointer | data | right pointer, arrows, a `root` pointer, no array; `TreeView` with `{ objects: true }`, sized to the levels in use) and `bstarray` draws circles with the array underneath. The tree view has an **Output** area (shown only once something has printed) (`.output`, one chip per printed value, newest marked), filled as a traversal prints.

**Adjacency matrix tree** (`bstmatrix`): `values[n]` is the value of node number n (first free slot is reused), `matrix[parent][child] = 1` for each edge, `root` is a node number. The matrix does not store left or right: a `child(node, go_left)` function (a call frame, not a button, `ocrParams` gives `goLeft`) scans the row and compares values, and every other operation calls it, so the call stack shows `child(1, False)` frames and the matrix row being scanned is highlighted (`hl` can be `{ node, cell: [row, column] }`). Fixed capacity of 20 nodes (`SIZE`), no growth (copying an n by n matrix would take hundreds of steps); a full matrix raises. `MatrixTreeView` adapts it to `TreeView`, which has a `below` hook for the matrix drawing. All ops exist, recursive and iterative, delete included.
