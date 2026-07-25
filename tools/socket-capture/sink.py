#!/usr/bin/env python3
"""Local ingest sink for the Baiak Idle socket capture userscript.

Listens on 127.0.0.1:8787 and appends every posted event as one NDJSON line to
captures/<session>.ndjson. Stdlib only, no dependencies.

    python3 tools/socket-capture/sink.py            # writes to tools/socket-capture/captures/
    python3 tools/socket-capture/sink.py --out /tmp/hunt --port 8787

Read-only by design: it accepts data, it never talks to the game.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

SAFE = re.compile(r"[^A-Za-z0-9._-]")

state = {
    "out_dir": Path(__file__).parent / "captures",
    "files": {},          # session -> open file handle
    "counts": {},         # session -> events written
    "started": time.time(),
    "lock": threading.Lock(),
    "quiet": False,
}


def handle_file(session: str):
    """Open (once) and return the NDJSON file for a session."""
    name = SAFE.sub("_", session) or "unnamed"
    fh = state["files"].get(name)
    if fh is None:
        state["out_dir"].mkdir(parents=True, exist_ok=True)
        path = state["out_dir"] / f"{name}.ndjson"
        fh = path.open("a", encoding="utf-8")
        state["files"][name] = fh
        state["counts"].setdefault(name, 0)
        print(f"[sink] capturing session {name} -> {path}", flush=True)
    return name, fh


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        # Chrome Private Network Access: an https page posting to 127.0.0.1 preflights for this.
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def _json(self, code: int, body: dict):
        payload = json.dumps(body).encode()
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_OPTIONS(self):  # noqa: N802
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):  # noqa: N802
        if self.path.startswith("/health") or self.path == "/":
            self._json(200, {
                "ok": True,
                "uptime_s": round(time.time() - state["started"], 1),
                "sessions": state["counts"],
                "out_dir": str(state["out_dir"].resolve()),
            })
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self):  # noqa: N802
        if not self.path.startswith("/ingest"):
            self._json(404, {"error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(length) or b"{}")
        except Exception as exc:  # malformed body — tell the client, keep serving
            self._json(400, {"error": f"bad body: {exc}"})
            return

        session = str(body.get("session") or "unnamed")
        events = body.get("events") or []
        if not isinstance(events, list):
            self._json(400, {"error": "events must be a list"})
            return

        with state["lock"]:
            name, fh = handle_file(session)
            for ev in events:
                fh.write(json.dumps(ev, ensure_ascii=False, separators=(",", ":")) + "\n")
            fh.flush()
            state["counts"][name] += len(events)
            total = state["counts"][name]

        if not state["quiet"]:
            kinds = {}
            for ev in events:
                key = ev.get("type") or ev.get("kind") or "?"
                kinds[key] = kinds.get(key, 0) + 1
            summary = " ".join(f"{k}={v}" for k, v in sorted(kinds.items(), key=lambda x: -x[1])[:6])
            print(f"[sink] +{len(events):4d} (total {total:6d}) {summary}", flush=True)

        self._json(200, {"ok": True, "written": len(events), "total": total})

    def log_message(self, *_args):  # silence the default request log
        pass


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8787)
    ap.add_argument("--out", type=Path, default=state["out_dir"], help="directory for .ndjson captures")
    ap.add_argument("--quiet", action="store_true", help="do not print per-batch summaries")
    args = ap.parse_args()

    state["out_dir"] = args.out
    state["quiet"] = args.quiet

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"[sink] listening on http://{args.host}:{args.port}/ingest", flush=True)
    print(f"[sink] writing to {args.out.resolve()}", flush=True)
    print("[sink] ctrl-c to stop", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[sink] stopping", flush=True)
    finally:
        for fh in state["files"].values():
            fh.close()
        for name, count in state["counts"].items():
            print(f"[sink] {name}: {count} events", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
