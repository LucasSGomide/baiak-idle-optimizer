#!/usr/bin/env python3
"""
Pull the *public* (unauthenticated) tRPC config endpoints into
data/server-config.json.

These need no token and carry no account data. The important one is
`adminConfig.monsterMult`: the live server-side stat multipliers applied on top
of the base numbers in the client bundle. Without it, every HP and damage figure
in data/monsters.json is wrong by a constant factor.

    python3 scripts/fetch_server_config.py

Only GET queries are issued, and only to procedures the client itself treats as
public config. Nothing here is authenticated, so no mutation is reachable.
See docs/knowledge-base/wiki/09: never replay authenticated tRPC calls.
"""

import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
BASE = "https://baiakidle.com/api/trpc"

# Read-only, no-input queries confirmed reachable without a token.
PUBLIC_QUERIES = [
    "adminConfig.monsterMult",
    "adminConfig.events",
    "adminConfig.partySlotPrices",
    "adminConfig.betaBanner",
    "market.config",
    "auction.config",
    "admin.storeCatalog",
    "donate.packages",
]

UA = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
)


def query(proc):
    url = f"{BASE}/{proc}?batch=1&input={urllib.parse.quote('{}')}"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        payload = json.loads(r.read().decode())
    entry = payload[0]
    if "error" in entry:
        return {"_error": entry["error"].get("data", {}).get("code", "ERROR")}
    return entry["result"]["data"]


def main():
    out = {}
    for proc in PUBLIC_QUERIES:
        try:
            out[proc] = query(proc)
            status = "ok"
        except Exception as e:  # noqa: BLE001 - report and continue
            out[proc] = {"_error": str(e)}
            status = f"failed: {e}"
        print(f"{proc:<30} {status}")

    DATA.mkdir(exist_ok=True)
    (DATA / "server-config.json").write_text(
        json.dumps(
            {
                "_fetched": datetime.now(timezone.utc).isoformat(),
                "_note": "public tRPC config, no auth; scripts/fetch_server_config.py",
                **out,
            },
            indent=1,
            ensure_ascii=False,
        )
    )

    mult = out.get("adminConfig.monsterMult", {}).get("config")
    if mult:
        print("\nlive monster multipliers (100 = base):")
        for kind, vals in mult.items():
            print(f"  {kind:<10} " + "  ".join(f"{k}={v}%" for k, v in vals.items()))


if __name__ == "__main__":
    main()
