# Data structures and algorithms visualiser

Interactive, browser-based visualisations for teaching data structures (and, later, algorithms).
No build step: plain HTML, CSS and JavaScript modules.

Currently: **array-based stack**, with two pointer conventions (`top` = last item or next free slot),
Python or OCR pseudocode, and OOP or procedural code.

## Running locally

ES modules do not load from `file://`, so serve the folder:

```
python3 -m http.server
```

then open <http://localhost:8000>.

## URL options

Adding an option to the URL fixes that setting and hides its control, so a link can set a task.

| Option | Effect |
|---|---|
| `?top=last-item` or `?top=next-free` | Which convention `top` uses |
| `?style=oop` or `?style=procedural` | How the code is written |
| `?lang=python` or `?lang=ocr` | Which language the code is shown in |
| `?code=off` | Hide the code completely (no toggle) |
| `?code=on` | Show the code at first (toggle still available) |
| `?vars=off` | Hide the `top` pointer and variable chips |

Example, for a "work out how this stack behaves" task: `?top=next-free&code=off&vars=off`

## Structure

- `js/structures/` — one file per variant (`stack-last-item.js`, `stack-next-free.js`), registered in `stack.js`
- `js/engine.js` — runs an operation step by step, automatically, or all at once
- `js/stack-view.js` — draws the stack
- `js/code-view.js` — expands code listings for the chosen language and style
- `js/settings.js` — URL options and remembered settings
