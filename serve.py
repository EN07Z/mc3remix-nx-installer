"""Local test server for mc3remix-nx-installer.

  python serve.py [port] [folder]
"""
import functools
import http.server
import os
import sys

TYPES = {
    '.mjs': 'text/javascript',
    '.js': 'text/javascript',
    '.wasm': 'application/wasm',
    '.json': 'application/json',
    '.nro': 'application/octet-stream',
    '.dkpk': 'application/octet-stream',
}


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **TYPES}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8195
    folder = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else '.')
    handler = functools.partial(Handler, directory=folder)
    with http.server.ThreadingHTTPServer(('127.0.0.1', port), handler) as srv:
        print(f'Serving {folder} at http://127.0.0.1:{port}/')
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
