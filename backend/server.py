"""Read-only, loopback-only HTTP adapter for TokenLens."""
import argparse
import gzip
import json
import mimetypes
import os
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

DIST = Path(__file__).resolve().parents[1] / "dist"


class Store:
    def __init__(self, reader):
        self.reader = reader
        self.lock = threading.Lock()
        self.etag = None
        self.payload = None
        self.ids = set()

    def snapshot(self):
        with self.lock:
            data = self.reader.snapshot()
            tag = f'"{data["revision"]}"'
            if self.etag != tag:
                payload = json.dumps(data, separators=(",", ":")).encode()
                self.payload = (payload, gzip.compress(payload, compresslevel=2))
                self.ids = {t["id"] for t in data["turns"]}
                self.etag = tag
            return self.etag, self.payload

    def detail(self, turn_id):
        with self.lock:
            if turn_id not in self.ids:
                return None
            return json.dumps(self.reader.detail(turn_id)).encode()


    def inspect(self, turn_id, kind, key):
        with self.lock:
            if turn_id not in self.ids:
                return None
            data = self.reader.inspect(turn_id,kind,key)
            return json.dumps(data,ensure_ascii=False).encode() if data is not None else None


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass  # Never print private IDs or request contents.

    def reply(self, status, body=b"", mime="application/json", **extra):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        if status != 304:
            self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'")
        for key, value in extra.items():
            self.send_header(key.replace("_", "-"), value)
        self.end_headers()
        if body:
            self.wfile.write(body)

    def do_GET(self):
        try:
            self.serve()
        except (BrokenPipeError, ConnectionResetError):
            return
        except Exception as exc:
            print("读取异常", type(exc).__name__, flush=True)
            self.reply(503, b'{"error":"read_failed"}')

    def serve(self):
        host = self.headers.get("Host", "")
        route = urlsplit(self.path).path
        navigation = (route in ("/", "/index.html")
                      and self.headers.get("Sec-Fetch-Mode") == "navigate"
                      and self.headers.get("Sec-Fetch-Dest") == "document")
        if (host not in (f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}")
            or self.headers.get("Origin", "http://" + host) != "http://" + host
            or (not navigation and self.headers.get("Sec-Fetch-Site", "none") not in ("none", "same-origin"))):
            return self.reply(403)
        if route.startswith("/api/"):
            if self.headers.get("X-TokenLens") != "1":
                return self.reply(403)
            if route == "/api/snapshot":
                tag, (plain, compressed) = self.server.store.snapshot()
                if self.headers.get("If-None-Match") == tag:
                    return self.reply(304, ETag=tag)
                if "gzip" in self.headers.get("Accept-Encoding", ""):
                    return self.reply(200, compressed, ETag=tag, Content_Encoding="gzip")
                return self.reply(200, plain, ETag=tag)
            if match := re.fullmatch(r"/api/turn/([a-zA-Z0-9_-]{1,100})/(response|item)/([a-zA-Z0-9_.-]{1,256})",route):
                data = self.server.store.inspect(*match.groups())
                if data is not None:
                    return self.reply(200, data)
                return self.reply(404)
            if match := re.fullmatch(r"/api/turn/([a-zA-Z0-9_-]{1,100})", route):
                data = self.server.store.detail(match[1])
                if data is not None:
                    return self.reply(200, data)
            return self.reply(404)
        if route == "/":
            route = "/index.html"
        if not re.fullmatch(r"/(?:index\.html|assets/[\w.-]+\.(?:js|css|svg|woff2))", route):
            return self.reply(404)
        path = (DIST / route[1:]).resolve()
        if not path.is_relative_to(DIST) or not path.is_file():
            return self.reply(404)
        mime = mimetypes.guess_type(str(path))[0] or "application/octet-stream"
        self.reply(200, path.read_bytes(), mime)


def main():
    from .reader import Reader
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    if not (DIST / "index.html").exists():
        raise SystemExit("请先运行 npm run build")
    home = Path(os.getenv("CODEX_HOME") or "~/.codex").expanduser().resolve()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.store = Store(Reader(home))
        print(f"TokenLens（透镜）   http://127.0.0.1:{server.server_port}/   Ctrl+C 停止", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
