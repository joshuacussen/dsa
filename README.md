# Data structures and algorithms visualiser

Interactive, browser-based visualisations for teaching data structures (and, later, algorithms).
No build step: plain HTML, CSS and JavaScript modules.

Currently:

- **Stacks**: array-based (two conventions for `top`: last item or next free slot) and linked list (A Level).
- **Queues**: linear and circular arrays (two conventions for `rear`), and linked list with `head` and `tail` (A Level).
- **Hash table** (A Level): three hash functions to choose from (modulo, folding, or the ASCII sum for word keys), by linear probing (with a DELETED marker) or by chaining (linked lists of nodes); insert, search and delete, each calling `hash_key` as a step.
- **Graph** (A Level): depth-first traversal from a vertex typed in the box, recursive or iterative (with a stack), on an adjacency list or an adjacency matrix, over four example graphs (one with a cycle, a tree, two parts, a directed graph).
- **Linked list** (A Level): kept in order, with insert, delete, search and traverse, as node objects or as an array with a free list (parallel `data` and `pointer` arrays, `start` and `free`, as OCR sets it out).
- **Binary search tree**, in three implementations: node objects, an array (children at 2i+1 and 2i+2) and an
  adjacency matrix. Insert, search, delete, and pre-, in- and post-order traversals written either recursively or
  iteratively (with a stack), with the recursion shown as a call stack, and a breadth-first traversal with a queue.

All code is shown in Python or OCR ERL (Exam Reference Language), as OOP or procedural code, and can be stepped
through line by line (forwards and backwards) with a watch window and call stack.

## Running locally

ES modules do not load from `file://`, so serve the folder:

```
python tools/serve.py
```

then open <http://localhost:8000>. (Use `python3` or `py` if `python` is not found. `python -m http.server`
also works on most machines, but on some Windows setups it serves `.js` files with the wrong type and the
page stays blank, which is why this script exists.)

## URL options

Adding an option to the URL fixes that setting and hides its control, so a link can set a task.

| Option | Effect |
|---|---|
| `?ds=stack`, `?ds=queue`, `?ds=list`, `?ds=hash`, `?ds=tree` or `?ds=graph` | Which structure to show (hides the navigation) |
| `?impl=array` or `?impl=linked` (stack); `?impl=linear`, `?impl=circular` or `?ds=queue&impl=linked` (queue); `?impl=bst` (node objects), `?impl=bstarray` (array) or `?impl=bstmatrix` (adjacency matrix) for the binary search tree; `?ds=list&impl=linked` or `?ds=list&impl=array` (free list) for the linked list; `?impl=probing` or `?impl=chaining` for the hash table; `?impl=adjlist` or `?impl=adjmatrix` for the graph |
| `?hash=mod`, `?hash=fold` or `?hash=ascii` | The hash table's hash function (hides the selector) | Which implementation (hides the selector). Alone, it also picks the structure (`linked` alone means the stack) |
| `?trav=recursive` or `?trav=iterative` | Trees: whether the traversals are written recursively or with a loop and a stack (hides the switch) |
| `?top=last-item` or `?top=next-free` | Which convention the stack's `top` uses |
| `?rear=last-item` or `?rear=next-free` | Which convention the queue's `rear` uses |
| `?empty=keep` or `?empty=reset` | Linear queue: whether the pointers go back to the start when it empties |
| `?style=oop` or `?style=procedural` | How the code is written |
| `?lang=python` or `?lang=ocr` (`erl` also works) | Which language the code is shown in |
| `?code=off` | Hide the code completely (no toggle) |
| `?code=on` | Show the code at first (toggle still available) |
| `?anim=on` or `off` | Animate changes in the linked drawings (hides its toggle) |
| `?stack=on` or `off` | Show or hide the call stack card (hides its toggle) |
| `?watch=on` or `off` | Show or hide the watch window (hides its toggle) |
| `?codesize=s`, `m`, `l` or `xl` | Size of the code and watch window text (hides the Code size control) |
| `?zoom=100`, `125` or `150` | Text and drawing size, for projecting (hides the zoom control) |
| `?vars=off` | Hide the `top` pointer, the state notes and the watch window |

The **Link** button in the header builds one of these addresses for what is on screen (structure, implementation and the settings that change how it behaves, with optional code style, language and "show the code at first") and copies it.

Example, for a "work out how this stack behaves" task: `?top=next-free&code=off&vars=off`

## Structure

- `js/structures/` — one file per variant (`stack-last-item.js`, `queue-next-free.js`, `linear-queue.js`, ...), grouped into structures and implementations in `index.js`
- `js/engine.js` — runs an operation step by step, automatically, or all at once
- `js/stack-view.js`, `js/queue-view.js` — draw each structure
- `js/tree-view.js` — draws a tree (node objects, or circles with the array or adjacency matrix under it)
- `js/watch-view.js` — the watch window
- `js/svg-stage.js`, `js/linked-view.js` — the SVG drawing area and the linked stack, queue and list drawn on it
- `js/structures/binary-tree*.js` — the three tree implementations
- `js/code-view.js` — expands code listings for the chosen language and style
- `js/settings.js` — URL options and remembered settings
- `tools/stamp.mjs` — writes the cache-busting versions into `index.html`

## Watch window and stepping back

Under the visual, the watch window shows the variables as the code writes them (`self.front`, `front` or
`maxSize`, depending on language and style): the attributes, a frame for the running function with its
parameters and locals (a local such as `value` reads "not assigned yet" until the line that sets it has
run), a second frame while one function calls another, and what was returned. A value that changed in
the last step is highlighted with its old value. `?vars=off` hides it.

**Step back** (or the left arrow key) goes back one step, across operations too, and **Step forward** (or the
right arrow key) goes forward again, including into operations you went back over. **Step over** (or the down
arrow key) runs the whole of a call on the current line, recursion included, and stops at the next line. Starting a new
operation drops the steps you went back over. With the code hidden, the left arrow undoes a whole
operation.

## Layout

The left column has one card for the operations and settings, with the stepping controls (Step/Auto, Step back,
Step forward, Step over, Finish, Speed) as its last row, and the visual under it. The right column holds the code,
the watch window and the call stack; it stays in view and scrolls by itself. Each of those cards folds away from its
header, and stays folded. The **View** menu in the header turns the code, the watch window and the call stack on and
off, and holds Animate, Code size, Zoom (for a projector) and dark mode. With the code hidden, the visual gets nearly
all the width and the watch window sits in a narrow column beside it.

On a wide screen, drag the divider between the columns (or focus it and use the left and right arrow keys, Shift for
bigger steps; double-click or Home resets) to give either more room. The position is remembered. Below 860px
everything stacks.

## Deploying

GitHub Pages lets browsers cache files for about ten minutes, which can leave a visitor with a new
`index.html` but old scripts. To prevent that, `index.html` carries an import map and `?v=` hashes
for every script and the stylesheet. **After editing anything under `js/` or `css/`, run:**

```
npm run stamp
```

`npm test` fails if the hashes are out of date. Nothing is built: the stamped `index.html` is what
gets deployed.

## Tests

```
npm install     # only needed if Playwright is not already installed globally
npm test
```

`tests/logic.test.js` runs every generator against a reference model (no browser).
`tests/ui.test.js` serves the folder and drives it with Playwright.
