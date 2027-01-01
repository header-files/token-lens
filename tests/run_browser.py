"""Run Playwright against an isolated TokenLens server with temporary Codex records."""
import os
import subprocess
import tempfile
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

from backend.reader import Reader
from backend.server import DIST, Handler, Store
from .fixtures import seed


def main():
    if not (DIST / "index.html").is_file():
        raise SystemExit("Run npm run build before the browser tests.")
    with tempfile.TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        home = Path(tmp)
        seed(home)
        server.store = Store(Reader(home))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            env = dict(os.environ, CODEX_HOME=tmp, TOKENLENS_TEST_URL=f"http://127.0.0.1:{server.server_port}/")
            for suite in ("overview", "inspector", "preferences"):
                subprocess.run(["node", f"tests/browser/{suite}.mjs"], env=env, check=True)
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    main()
