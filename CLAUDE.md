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

A **hash table** (nav "Hash table", `?ds=hash`; see Hash table notes). A **linked list** (nav "Linked list", `?ds=list`, node objects kept in order; see Linked stack, queue and list notes). Array-based **stack**, **linked stack** and **linked queue** (object nodes with `data`/`next`, a `head` and, for the queue, a `tail`, drawn in the SVG stage; the implementation is called "Linked list"), **circular queue** and **linear queue**. A **binary search tree** (nav "Binary tree", `?ds=tree`) is built in three implementations (node objects, array, adjacency matrix); the general "Tree" nav entry (`#navSoon`) stays disabled and hides with the rest of the nav when `?ds=` is set.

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
- `js/tree-view.js` — `TreeView` (trees on the SVG stage); `js/structures/binary-tree.js`, `binary-tree-array.js`, `binary-tree-matrix.js` — the three tree implementations, sharing `tree-shared.js` (see Binary tree notes)
- `js/code-view.js` — expands listing tokens (`{top}`, `{items}`, `{size}`), adds headers, colours code
- `js/settings.js` — URL params (lock a setting) and localStorage (remember it)
- `js/structures/stack*.js` — one file per convention, registered in `stack.js`

**How an operation is defined:** a listing (lines with ids, written once with tokens, with `py` and
`ocr` text) plus a generator `gen(S, L, arg)` that yields `{line, msg, hl?, error?}` *before* each
line runs (so the highlighted line is the next to execute) and changes state after the yield. It
returns `{msg, ret?, error?}`. Line ids link the listing to the generator.

## Watch window and stepping back

The watch window (`#watch`, in the right column under the code; toggled from the View menu) replaced
the variable chips. Blocks: attributes (`self.x` / `x` / camelCase in ERL), the running function's frame
with parameters and declared `locals` (op metadata, e.g. `locals: ['value']` on pop/dequeue; unassigned
ones read "not assigned yet"), the innermost callee's frame during a call (its parameters and its own `locals`, kept per frame by `call()`), Returned, and "Exception raised" (red) when an operation ended in a raise. Changes since the previous
step are highlighted with the old value (`noteChanges`). The **call stack** is its own card (`#stackCard`, header "Call stack" toggle, `?stack=on|off`): `stackFrames()` in `main.js` lists the running frames newest first (callee with "called from line N", then the operation with its argument, then Main program), drawn by `renderStack`. After an operation starts in code mode, focus moves to Step forward so Space/Enter steps with no mouse trip. Frames are the start of the recursion call-frame
stack planned for trees.

**Step back works by replay** (buttons "Step back" / "Step forward", arrow keys): `main.js` keeps a timeline `tl` of `{ key, arg, S0 }` (the operation, its
argument, and a `structuredClone` of the state it started from) and `at`. Any position is recreated by
`launch()` (clone S0, new generator) then silently advancing; `goTo(i, p)`, `goToEnd(i)`, `showInitial()`.
This **relies on operations being deterministic** (a logic test guards it): never use randomness or
external state inside a generator; pick random values before the operation starts (as `startOp` does).
Starting a new operation truncates the redo history. With code hidden, Back/Next act on whole operations
and never reveal steps. **Step over** (`#over`, down arrow key) runs the current line's calls to the end without showing them:
`Runner.advanceUntil(test)` steps silently until a step's `frames` are no deeper than now, so a position reached by
Step over is still an ordinary step count and Step back works as usual.

## Layout

`.app` is up to 1600px wide. Redesigned (December 2026) to give the visual more room. A grid holds the main column (`.main`: `#opsCard`, operations and settings with the stepping controls as its last row, `#stepCard`, a `.steprow` div hidden with the code; then `#visualCard`, the visualisation and message), a draggable divider (`#divider`, keyboard
accessible, 25%–75%, remembered in `dsv.split`) and the right column (`#side`: `#codeCard`, `#watchCard`, `#stackCard`, in that order). `#side` is `position: sticky` with its own scroll (`max-height` divided by `--zoom`, because CSS zoom scales `vh`); below 860px everything stacks in that order. With the code hidden, `.grid.no-code` gives the watch window a narrow column; with the watch window off too, `.grid.no-side` centres the visual alone.

The header has the nav and a **View menu** (`#viewBtn` / `#viewPanel`, closes on Escape or an outside click) holding the card toggles `#showCode`, `#showWatch` (`settings.watch`, `?watch=on|off`, forced off by `?vars=off`), `#showStack`, plus `#showAnim`, `#codeSize`, `#zoom` and `#theme`; each sits in a `*Wrap` label that `applyVisibility()` hides when a URL locks it. Code, watch and call stack cards are `.collapsible`: the `.cardtoggle` button in the `h2` folds the `.cardbody` (remembered as `dsv.fold.<id>`). UI tests open the menu with `viewMenu(page)` before touching its controls.

A Zoom control (`?zoom=`, CSS `zoom` on `<html>`) scales everything for projecting. The code and watch window text size is a
setting ("Code size", `?codesize=s|m|l|xl`, CSS variable `--code-size`); an earlier automatic scaling
by container query was removed because Joshua did not like the size changing. Joshua uses it both
projected in lessons and on students' laptops/Chromebooks (1366×768 is the size to check).

## Decisions for trees (agreed with Joshua, built)

- Large structures (trees, linked lists) are drawn in the reusable **SVG stage**, which scales to fit; zoom/pan only if needed later. Stack and queue keep their HTML views.
- Recursion shows as a **stack of call frames** in the call stack card.
- The array implementation draws the tree with its **array** underneath; the matrix one draws the **adjacency matrix** underneath. They are in a **separate area** (`.treedata`, its own `SvgStage`, under a rule) with fixed cells, so they never move or rescale when the tree changes (Joshua found the moving data confusing). The tree's area keeps a fixed shape and top (`fixedShape` in `tree-view.js`, room for all seven levels), so the data area never moves; a wider tree is drawn smaller in it. In all three the **root is pinned to the middle** of the area (Joshua asked; `centred()` in `tree-view.js`), so a lopsided tree is drawn smaller rather than sliding sideways.

## Next steps (Joshua's wishes)

1. Still to build for queues: linear **shuffle-down** (front fixed at 0, dequeue loops to move items left).
   Then graph (H446). Possible extra circular variants (spare slot,
   or front + length with no rear) only if wanted; he teaches the length attribute (see below).
   Linked lists are A Level only.
2. The December 2026 design review's items are all done (per-frame locals, exceptions, the Recursive/Iterative
   switch, the shared tree module, the depth limit as a plain message, the Stack class in setup, Step over).
3. Searching and sorting algorithm visualisers later, hence the repo name.
4. Ideas not yet built: predict-then-reveal mode ("what will the stack look like after these
   operations?"), a recursive delete for trees.
5. Views share an informal interface (`build(size)`, `render(S, convention, hl, opts)`).
6. Queue is drawn as a row, not a ring; a ring view would suit the circular idea.

## Linked stack, queue and list notes

**Linked list** (`structures/linked-list.js`, structure `list`, implementation `linked`, label "Node objects"; A Level): insert keeps the list in order (`if head is None or value < head.data:` link in front, else walk `current` while `current.next.data < value`, then `new_node.next = current.next; current.next = new_node`); delete (a function, True/False) moves head or links `current.next` past the node; search walks `current` (True/False); traverse prints into the Output area (`LinkedView` with `{ output: true }`, `S.output`). `S.place` is a drawing aid: where a node off the list sits on the second row, as a position along it (a new node follows `current` under the gap it will fill; a deleted one stays under its old place, still pointing on). All linked views have a minimum scale of 0.8 and scroll sideways (`.hscroll`), keeping the highlighted node in view. 

**Array with a free list** (`structures/linked-list-array.js`, implementation `array`, label "Array (free list)"; as OCR sets it out): parallel arrays `data` and `pointer` (named after OCR's Pointer column), -1 for null, `start` and `free`; the Size selector sets the array size, and every slot starts on the free list in order. Insert raises "List is full" when `free == -1`, takes the slot at `free`, then links it in order (the same walk as the node version); delete unlinks the slot into `removed`, then pushes it onto the front of the free list; the old value stays in `data` (drawn faded). `bounded: false` only keeps it out of the generic stack/queue tests. Drawn by `ArrayListView` (`array-list-view.js`): three rows of boxes (the list from `start`, a slot between lists at `S.place`, the free list from `free`), each with its index and its pointer as a number, and under a rule the two arrays as a table (fixed size, room for 8 columns) with `start` and `free` marked under their columns.

`main.js` `launch()` puts the argument into the first parameter (`L[params[0]]`) before the operation starts, so `value` shows in the watch window from the first step (traversals with `rootArg` set their own).

Shared pieces (node state, `prune`, `ref`, the Node constructor op and the Node class setup lines) are in `structures/linked-shared.js`. The linked queue (`linked-queue.js`) enqueues by building a node, then `if is_empty(): head = new_node else: tail.next = new_node`, then `tail = new_node`; dequeue moves head on and, if head is now empty, sets `tail = None` (a step that only runs for the last item). A new node waits on the second row just past the back, then joins the row when linked. `?impl=linked` alone picks the stack; use `?ds=queue&impl=linked` for the queue.

`structures/linked-stack.js`: no max size, so `bounded: false`, `noSize: true`, no `isFull`, and `pointerKey: null` (main.js hides the pointer and size controls for these). State is `{ head, nextId, nodes: {id: {id, data, next}}, fresh }`; `hl` passed to the view is a node id. A node not reachable from `head` is drawn on a second row: dashed while being built in a push, faded after a pop until the next push/pop (`prune`). Node references show in the watch window as `Node(7)`; empty is `None` / `null` (ERL uses lowercase `null`). Push calls the **Node constructor** as a call frame (`nodeInit` in the ops, no button; `ctor: true` makes the header `def __init__(self, data)` / `public procedure new(pData)` in every style; `ocrParams` gives ERL's `pData`). `call()` takes an `args` array that the call stack and watch window show (`__init__(4)`). Any new structure that creates objects should do the same. **Animation:** descriptors with `animates: true` get `render(S, conv, hl, { animate: ms })` on forward steps only (`animNext` / `jumping` in `main.js`; step back, redo and hidden-code never animate). The view remembers where nodes and arrows were drawn (`prev`) and tweens what moved (`SvgStage.tween`, `fit({defer})`); new things fade in. Header "Animate" toggle, `?anim=on|off`, off under `prefers-reduced-motion`; the duration is capped by the Speed slider. The stage keeps a fixed height (two rows reserved) so layout does not jump. `SvgStage.setView` sets the element's max width and aspect ratio from the viewBox, so a tween rescales smoothly (setting them to the final values up front made the drawing shrink and then grow); the linked views use `fit({ align: 'start' })` so the head never slides sideways, and tween from `settled`, the last target, not a half-finished frame. Generic logic tests use `arrayImplementations()`; the linked stack has its own tests.

## Hash table notes

Structure `hash`, two implementations sharing `hash_key(key)` (a call frame with no button, `hashKey` op, with its own locals; every operation calls it through `hashed()`, which yields the calling line before and after). The **Hash function** select (descriptor `options`, `?hash=mod|fold|ascii`, one convention each, built by `hashConventions`; changing it empties the table) picks `key MOD max_size`, folding (add the digits in pairs with `MOD 100` / `DIV 100`, then MOD) or the ASCII sum (add `ord(key[i])` / `ASC(...)`, then MOD; keys are words). `badKey(S, k)` turns away anything else before the first step with a plain message (numbers up to nine digits, words up to 12 characters); descriptors may give `randomArg(S)` (an empty box) and `maxLength(S)` (the box's limit, otherwise 4). main.js reads a callee's metadata from the convention first, so each hash function shows its own locals. Duplicates are allowed (it is a bag of keys). The Size selector sets `max_size`. Ops have a `key` parameter: `main.js` now passes the input box to any op with a parameter (not only `value`), except `rootArg` traversals.

- `probing`, "Linear probing" (`structures/hash-probing.js`): `table` of `null | key | DELETED` (JS marker `'#deleted'`; the code has a `DELETED` constant, `const` in ERL). Insert moves along `(index + 1) MOD max_size` counting moves, and raises "Table is full" when `count == max_size`; it reuses DELETED slots. Search and delete stop at an empty slot (or after `max_size` moves) and go past DELETED ones; delete marks the slot DELETED. `HashView` (`hash-view.js`): one row of slots (room for eight), DELETED dashed, `▲ index` under the highlighted slot.
- `chaining`, "Chaining" (`structures/hash-chaining.js`): `table` of node ids, nodes as in `linked-shared.js`, Node constructor as a call frame. Insert appends to the end of the chain (walking `current`); delete moves the slot on or links `current.next` past the node. `ChainView`: the table as an array (touching cells down the side, labelled `table`; Joshua wanted it to read as an array with a linked list at each index) with chains running right; `S.place` (`{ id: { slot, at } }`, `slot: null` before hashing) puts a node being added at the end of its chain (dashed), and a deleted node faded at its old position with the skipping link drawn over it. `hl` is `{ slot }` or `{ node }`.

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
- A callee with local variables is passed to `call()` as a function, `(CL) => grow(S, CL)`, so it gets its own locals object (never the caller's `L`); they travel in `frames[i].locals` and show in the watch window (declare them in `opMeta[key].locals`).
- **Raising:** yield the error step on the raise line, then `throw raise(exception, msg)` (`call.js`). Nothing catches it, so it unwinds every open call; `Runner.advance` turns a `Raised` into a finished operation `{msg, error: true, raised}`, and main.js shows the "Exception raised" block. Any other thrown error is a real bug and is rethrown.
- Circular queue state keeps a `live` array (drawing aid) so slots turn live/ghost at the right step; queue `length` distinguishes full from empty. OCR uses `MOD`, Python `%`.
- The code card is `hidden` but its listing is still in the DOM when code is off.

- GitHub Pages must be enabled manually (Settings → Pages → `main`, root).
- A step's highlighted line is the one *about to* run; state shown with it is the state before it runs.
- After a pop, the old value stays in the array and is drawn faded ("ghost"), deliberately.

## Graph notes

Structure `graph` (`structures/graph.js`, `graph-view.js`), implementations `adjlist` ("Adjacency list"), `adjmatrix` ("Adjacency matrix") and `objects` ("Vertex objects": a `Vertex` class with `name`, `neighbours`, a list of Vertex objects, and its own `visited` attribute; the graph holds `vertices`; the code is called with `Vertex(A)`, which `parseArg` makes from the box's letter; drawn with a row per object under the graph, `drawObjects`). One set of listings and generators serves all three (`words(kind)` gives the lines that differ). Four fixed example graphs (`GRAPHS`: `cycle`, `tree`, `parts`, `directed`) picked with the descriptor `options` select (`?graph=`), one convention per graph. Traversals: `depthFirst` (a `dfs` call frame per vertex, visited reset first) and `depthFirstIter` (a `Stack`), switched by the Recursive/Iterative switch, and `breadthFirst` (a `Queue`, a vertex marked visited as it joins the queue; offered with either switch setting). The setup listing always has the Queue class. Neighbours are visited in index order. The box takes a vertex name: descriptors may give `parseArg(raw, S)` (letter to index) and `pickExisting` (an empty box picks a vertex). `formatValue` shows arrays as `[True, False]`. Visited vertices are filled; the list or matrix sits in a `.treedata` area underneath with the part being read highlighted.

## Binary tree notes

Three implementations of a binary search tree, chosen with the Implementation selector (`?impl=`):

- `bst`, "OOP (node objects)", `structures/binary-tree.js`: nodes `{id, data, left, right}`, a `root`, a Node constructor call frame like the linked lists. Drawn as node objects (left pointer | data | right pointer, arrows, a `root` pointer, no array): `TreeView` with `{ objects: true }`.
- `bstarray`, "Array", `binary-tree-array.js`: values at index i with children at 2i+1 and 2i+2. The array **starts at 31 slots** (five levels) and insert calls a `grow()` frame (new array of 2n+1, copy loop) when it needs a slot past the end, up to 127 (seven levels); then `grow()` raises. Drawn as circles with the array underneath (`ArrayTreeView` adapts the state to `TreeView`, passing `{ data: drawArray }`).
- `bstmatrix`, "Adjacency matrix", `binary-tree-matrix.js`: `values[n]` is node n's value (the first free number is reused), `matrix[parent][child] = 1` per edge, `root` is a node number. The matrix does not say left or right, so a `child(node, go_left)` function (a call frame, no button; `ocrParams` gives `goLeft`) scans the row and compares values, and every other operation calls it; the scanned cell is highlighted (`hl` can be `{ node, cell: [row, column] }`). Fixed at 20 nodes (growing would copy n by n cells), so a full matrix raises. Drawn as circles with the matrix underneath (`MatrixTreeView`, passing `{ data: drawMatrix }` to `TreeView`).

Operations in all three: insert, search, delete (all iterative), breadth-first, and pre-, in- and post-order traversals written **recursively** (each call a frame; `call()` nests, so steps carry `frames`, and `curFrames` in main.js drives the call stack card) or **iteratively** (a `Stack` object of nodes, indices or node numbers, shown in the watch window as `stack = [...]`; the listings assume a `Stack` class with push/pop/peek/is_empty). **Breadth-first** (`breadthFirst`, label "Breadth-first") has one version, a loop with a `Queue` object (`queue = [...]` in the watch window; left child enqueued before right), so its metadata has neither flag and it is offered with either switch setting. The setup listing always has the **`Queue` class** (`queueClass` in `tree-shared.js`; Python list with `pop(0)`, ERL a linear array queue with `front`/`rear`, enough because each node is enqueued once). The **Recursive / Iterative switch** (`#travWrap`, `settings.trav`, `?trav=recursive|iterative`) picks which traversals are offered: op metadata marks them `recursive: true` or `iterative: true`, `visibleOps()` in main.js filters the buttons and code tabs, and `counterpart()` keeps the listing in view when switching. Iterative ops have the same labels; their keys end in `Iter`.

**Shared code** (`structures/tree-shared.js`): `less`/`same`, `OP_ORDER`, `traversalMeta`, `walkListings` (the three recursive listings from a test, print and child arguments), the recursive traversal itself (`walk`, `traversals(A)`), `outputMsg`, `STACK_LINE`, `stackClass`/`withStack`, `makeOps` and `treeDescriptor`. Each implementation gives an adapter `A` describing a *place* (node id, index or node number): `root`, `arg` (as the code sees it), `hl`, `empty`, `ifMsg`, `value`, `visit`, `child` (a generator, so the matrix can call `child()`), `callMsg`, `start`, `param`. Insert, search, delete and the iterative traversals stay in each file, because their code and steps really differ.

Traversal ops have `rootArg: true`; the descriptor's `rootArg` (from `treeDescriptor`) has `start(S)`, the place main.js calls the traversal with, and `arg(S, p)`, how the call stack names it (`in_order(Node(50))`). The setup listing gets the **`Stack` class** in front (Python list-based; ERL an array with `top`) when `?trav=` / the switch is iterative: `setup(lang, style, size, { trav })`. Descriptors also give `values(S)`, so Search and Delete with an empty box pick a value that is in the tree (chosen before the operation starts, so replay still works).

Delete: node objects track `parent`, copy in the in-order successor when there are two children, then link the parent past the node (unlinked nodes are pruned by `start(S)` at the next operation); the array keeps copying the smallest value on the right (or largest on the left) up into the slot until the end of the chain is a leaf, so nothing shifts; the matrix does the node-object algorithm with 0s and 1s.

Drawing: a **compact layout** (`layout()` in `tree-view.js`: each parent centred over its children, subtrees pushed apart only as far as their contours need, so nodes on different levels share columns; node-object slot `O_NODE + 20`). Joshua found a big node-object tree too small to use, so the node-object stage has a minimum scale (`MIN_SCALE = 0.8`, `SvgStage`'s `minScale`): a tree still too wide scrolls sideways in `.treescroll`, centred on the root (`keepRootInView`). The array and matrix trees keep their fixed-shape area (with the same minimum, so they scroll only in a very narrow column); inserts and deletes can slide nodes along (animated); the top row is kept free for a node still being built. Seven levels at most for node objects and the array (`MAX_DEPTH = 6`); the matrix is limited by its 20 nodes instead. The node-object limit is the visualiser's, not the code's, so insert checks it before its first step and ends with a plain message and no code line; the array's limit is in its code (`grow()` raises), as is the full matrix (insert raises). The tree view has an **Output** area (`.output`, one chip per printed value, newest marked), hidden (but keeping its space) until something has printed. `Runner.runAll` (Finish, hidden-code mode) allows up to 200,000 steps; a matrix traversal takes thousands.
