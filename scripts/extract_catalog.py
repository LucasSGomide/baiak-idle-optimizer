#!/usr/bin/env python3
"""
Extract the hunt list, monster table and item-value table from the Baiak Idle
client bundle into data/hunts.json, data/monsters.json, data/items.json.

The bundle is minified and its hash changes on every deploy, so nothing here is
allowed to depend on a filename, a byte offset, or a minified variable name.
Everything is located by *code shape*, which has been stable so far.

    python3 scripts/extract_catalog.py            # fetch live bundle
    python3 scripts/extract_catalog.py --bundle f.js   # use a local copy

Read-only: fetches two public static assets, sends no credentials.
"""

import argparse
import json
import re
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
SITE = "https://baiakidle.com"


def fetch(url):
    # Cloudflare 403s the default urllib agent; a normal browser UA is enough.
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
            )
        },
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", "replace")


def find_bundle_url():
    """
    Locate the hashed entry-point module.

    There are two separate bundles and they are versioned independently:
      /jogar/assets/index-*.js  the game client  <- authoritative, preferred
      /assets/index-*.js        the site + wiki

    Both embed the same catalog (verified byte-identical 2026-07-24), but the
    game bundle is the one that actually runs the game, so prefer it.
    """
    for path, pattern in (
        ("/jogar/", r'<script[^>]+src="(/jogar/assets/index-[^"]+\.js)"'),
        ("/", r'<script[^>]+src="(/assets/index-[^"]+\.js)"'),
    ):
        m = re.search(pattern, fetch(SITE + path))
        if m:
            return SITE + m.group(1)
    raise SystemExit("could not find an entry bundle at /jogar/ or /")


def match_literal(s, start):
    """Brace-match a JS object/array literal beginning at s[start]."""
    open_c = s[start]
    close_c = {"{": "}", "[": "]"}[open_c]
    depth = 0
    i = start
    while i < len(s):
        c = s[i]
        if c in "\"'`":
            q = c
            i += 1
            while i < len(s):
                if s[i] == "\\":
                    i += 2
                    continue
                if s[i] == q:
                    break
                i += 1
        elif c == open_c:
            depth += 1
        elif c == close_c:
            depth -= 1
            if depth == 0:
                return s[start : i + 1]
        i += 1
    raise ValueError("unbalanced literal")


def literal_after(s, pos):
    """Return the literal that starts at the first { or [ at/after pos."""
    while s[pos] not in "{[":
        pos += 1
    return match_literal(s, pos)


def locate_monster_tables(s):
    """
    The bundle builds its final monster table with, in effect:

        vn = Object.fromEntries(Object.entries(BASE).map(([e,a]) => {
               const n = OVERRIDE[a.name.toLowerCase()] ?? {}, t = EXTRA[e] ?? {};
               return [e, {...a, ...n, ...t, loot: resolveLoot(e, a.loot)}]
             }))

    OVERRIDE wins on every key it defines (shallow spread). We recover the two
    minified names from that expression rather than hardcoding them.
    """
    m = re.search(
        r"Object\.entries\((\w+)\)\.map\(\(\[(\w+),(\w+)\]\)=>\{"
        r"const (\w+)=(\w+)\[\3\.name\.toLowerCase\(\)\]",
        s,
    )
    if not m:
        raise SystemExit("monster merge expression not found - bundle shape changed")
    base_name, override_name = m.group(1), m.group(5)

    def biggest_literal(name):
        best = None
        for d in re.finditer(r"(?<![\w$.])" + name + r"\s*=\s*(?=[\{\[])", s):
            lit = match_literal(s, d.end())
            if best is None or len(lit) > len(best):
                best = lit
        if not best:
            raise SystemExit(f"literal for {name} not found")
        return best

    return biggest_literal(base_name), biggest_literal(override_name)


def locate_hunts(s):
    m = re.search(r'=\s*(\[\s*\{\s*id:"[a-z0-9-]+",name:"[^"]*",minLevel:)', s)
    if not m:
        raise SystemExit("hunt array not found - bundle shape changed")
    return literal_after(s, m.start(1))


def locate_items(s):
    m = re.search(r'\{\s*"gold coin"\s*:\s*\{\s*value\s*:', s)
    if not m:
        raise SystemExit("item value table not found - bundle shape changed")
    return match_literal(s, m.start())


def eval_js(base, override, hunts, items):
    """Evaluate the four literals in node and emit plain JSON."""
    script = f"""
const BASE = {base};
const OVERRIDE = {override};
const HUNTS = {hunts};
const ITEMS = {items};

// Same shallow merge the client performs: OVERRIDE wins key-by-key.
const monsters = Object.fromEntries(Object.entries(BASE).map(([k, a]) => {{
  const o = OVERRIDE[a.name.toLowerCase()] ?? {{}};
  return [k, {{ ...a, ...o }}];
}}));

process.stdout.write(JSON.stringify({{
  monsters,
  hunts: HUNTS,
  items: ITEMS,
  _base_only: Object.fromEntries(Object.entries(BASE).map(([k, a]) => [k, a.resist ?? null])),
}}));
"""
    with tempfile.NamedTemporaryFile("w", suffix=".mjs", delete=False) as f:
        f.write(script)
        path = f.name
    try:
        out = subprocess.run(
            ["node", path], capture_output=True, text=True, check=True
        ).stdout
    except subprocess.CalledProcessError as e:
        raise SystemExit(f"node failed: {e.stderr[:2000]}")
    finally:
        Path(path).unlink(missing_ok=True)
    return json.loads(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bundle", help="path to a local bundle copy")
    args = ap.parse_args()

    if args.bundle:
        src = Path(args.bundle).read_text(encoding="utf-8", errors="replace")
        origin = args.bundle
    else:
        url = find_bundle_url()
        print(f"bundle: {url}", file=sys.stderr)
        src = fetch(url)
        origin = url

    base, override = locate_monster_tables(src)
    hunts = locate_hunts(src)
    items = locate_items(src)
    data = eval_js(base, override, hunts, items)

    DATA.mkdir(exist_ok=True)
    meta = {"_source": origin, "_note": "extracted by scripts/extract_catalog.py"}

    # Flag monsters whose resistances the override table silently replaced with a
    # *different* set of keys - the base table is the one the wiki tends to quote.
    disagree = []
    for key, mon in data["monsters"].items():
        base_resist = data["_base_only"].get(key)
        if base_resist and mon.get("resist") != base_resist:
            dropped = {
                k: v for k, v in base_resist.items() if k not in (mon.get("resist") or {})
            }
            if dropped:
                disagree.append({"monster": key, "dropped_from_base": dropped})

    (DATA / "monsters.json").write_text(
        json.dumps({**meta, "monsters": data["monsters"]}, indent=1, ensure_ascii=False)
    )
    (DATA / "hunts.json").write_text(
        json.dumps({**meta, "hunts": data["hunts"]}, indent=1, ensure_ascii=False)
    )
    (DATA / "items.json").write_text(
        json.dumps({**meta, "items": data["items"]}, indent=1, ensure_ascii=False)
    )
    (DATA / "resist-table-conflicts.json").write_text(
        json.dumps({**meta, "conflicts": disagree}, indent=1, ensure_ascii=False)
    )

    print(
        f"monsters={len(data['monsters'])} hunts={len(data['hunts'])} "
        f"items={len(data['items'])} resist_conflicts={len(disagree)}",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
