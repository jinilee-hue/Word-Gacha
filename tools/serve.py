"""Local server for Word Gacha with caching off (Chrome kept old sprite sheets next to a new clips.json → torn frames).
  python3 tools/serve.py [port]      (default 5397, binds 127.0.0.1, serves this folder)"""
import http.server, functools, pathlib, sys

class NoStore(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 5397
root = pathlib.Path(__file__).resolve().parent.parent
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(NoStore, directory=str(root))).serve_forever()
