#!/usr/bin/env python3
"""Local ingest sink for the Baiak Idle socket capture userscript.

Listens on 127.0.0.1:8787 and appends every posted event as one NDJSON line to
captures/<session>.ndjson. Stdlib only, no dependencies.

    python3 tools/socket-capture/sink.py            # writes to tools/socket-capture/captures/
    python3 tools/socket-capture/sink.py --out /tmp/hunt --port 8787
    python3 tools/socket-capture/sink.py --duration 0    # run until ctrl-c

By default it records a fixed 15-minute window that starts at the *first combat frame*, not at
start-up — you have to reload the game tab after the sink is listening, and that setup time must not
eat into the sample.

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
DURATION = re.compile(r"(\d+(?:\.\d+)?)\s*([smh]?)")

state = {
    "out_dir": Path(__file__).parent / "captures",
    "files": {},          # session -> open file handle
    "counts": {},         # session -> events written
    "started": time.time(),
    "lock": threading.Lock(),
    "quiet": False,
    "duration_s": 0.0,    # 0 = no window, run until ctrl-c
    "deadline": None,     # wall clock when the window closes; None = unarmed
    "combat_entries": 0,
}


def parse_duration(text: str) -> float:
    """'900' / '15m' / '1h30m' -> seconds. 0 disables the window."""
    parts = [m for m in DURATION.finditer(text.strip()) if m.group(0).strip()]
    if not parts or "".join(m.group(0) for m in parts).replace(" ", "") != text.strip():
        raise argparse.ArgumentTypeError(f"bad duration {text!r} — try 900, 15m or 1h30m")
    unit = {"": 1, "s": 1, "m": 60, "h": 3600}
    return sum(float(m.group(1)) * unit[m.group(2)] for m in parts)


def human(seconds: float) -> str:
    seconds = max(0, int(round(seconds)))
    return f"{seconds // 60}m{seconds % 60:02d}s"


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

        combat = sum(1 for ev in events if ev.get("type") == "combatlog")

        with state["lock"]:
            name, fh = handle_file(session)
            for ev in events:
                fh.write(json.dumps(ev, ensure_ascii=False, separators=(",", ":")) + "\n")
            fh.flush()
            state["counts"][name] += len(events)
            state["combat_entries"] += combat
            total = state["counts"][name]
            # The window starts at the first combat frame, so waiting for the tab reload is free.
            armed = False
            if combat and state["duration_s"] and state["deadline"] is None:
                state["deadline"] = time.time() + state["duration_s"]
                armed = True

        if armed:
            print(f"[sink] window armed — recording {human(state['duration_s'])}", flush=True)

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


def watchdog(server: ThreadingHTTPServer) -> None:
    """Wait for the window to be armed, count it down, then stop the server."""
    hinted = False
    while True:
        time.sleep(1)
        deadline = state["deadline"]
        if deadline is None:
            if not hinted and time.time() - state["started"] > 60:
                hinted = True
                print("[sink] still no combat frames after 60s — is the game tab reloaded "
                      "and hunting? (see README, step 3)", flush=True)
            continue
        left = deadline - time.time()
        if left <= 0:
            print(f"[sink] window complete — {state['combat_entries']} combat frames", flush=True)
            server.shutdown()
            return
        if left >= 55 and round(left) % 60 == 0:
            print(f"[sink] {human(left)} left", flush=True)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8787)
    ap.add_argument("--out", type=Path, default=state["out_dir"], help="directory for .ndjson captures")
    ap.add_argument("--quiet", action="store_true", help="do not print per-batch summaries")
    ap.add_argument("--duration", type=parse_duration, default=15 * 60.0,
                    help="how long to record once the first combat frame arrives "
                         "(900, 15m, 1h30m; 0 = until ctrl-c). Default 15m")
    args = ap.parse_args()

    state["out_dir"] = args.out
    state["quiet"] = args.quiet
    state["duration_s"] = args.duration

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"[sink] listening on http://{args.host}:{args.port}/ingest", flush=True)
    print(f"[sink] writing to {args.out.resolve()}", flush=True)
    if state["duration_s"]:
        print(f"[sink] will record {human(state['duration_s'])} from the first combat frame — "
              "reload the game tab now", flush=True)
        threading.Thread(target=watchdog, args=(server,), daemon=True).start()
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
