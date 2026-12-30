from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import os

BASE = Path(__file__).resolve().parent
os.chdir(BASE)

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

if __name__ == "__main__":
    host, port = "127.0.0.1", 8765
    print(f"Evolution Lab V1 running at http://{host}:{port}")
    ThreadingHTTPServer((host, port), Handler).serve_forever()
