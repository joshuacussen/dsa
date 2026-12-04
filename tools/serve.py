"""Local server for the visualiser:  python tools/serve.py [port]

Why not `python -m http.server`? On Windows, Python can take file types from the registry and
serve .js as text/plain, and browsers refuse to run ES modules sent that way. This sets the
types itself, always serves the repository folder (wherever you run it from), listens only on
this computer, and turns caching off so edits show up straight away.
"""
import functools
import http.server
import mimetypes
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TYPES = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html'}

for ext, kind in TYPES.items():
    mimetypes.add_type(kind, ext)


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **TYPES}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    handler = functools.partial(Handler, directory=ROOT)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), handler)
    print(f'Serving {ROOT}\nOpen http://localhost:{port}  (Ctrl+C to stop)')
    server.serve_forever()
