#!/usr/bin/env python3
"""
Extract the hunt list, monster table, runtime item table, boss roster and spell
book from the Baiak Idle client bundle into
data/{hunts,monsters,items,bosses,spells}.json.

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


def biggest_literal(s, name):
    """
    The largest literal ever assigned to `name`. Minifiers reuse short names
    freely, so size is what disambiguates the data table from the noise.
    """
    best = None
    for d in re.finditer(r"(?<![\w$.])" + name + r"\s*=\s*(?=[\{\[])", s):
        lit = match_literal(s, d.end())
        if best is None or len(lit) > len(best):
            best = lit
    if not best:
        raise SystemExit(f"literal for {name} not found")
    return best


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
    return biggest_literal(s, base_name), biggest_literal(s, override_name)


def locate_hunts(s):
    m = re.search(r'=\s*(\[\s*\{\s*id:"[a-z0-9-]+",name:"[^"]*",minLevel:)', s)
    if not m:
        raise SystemExit("hunt array not found - bundle shape changed")
    return literal_after(s, m.start(1))


def locate_bosses(s):
    """
    The Auto-Boss / Bosstiary roster.

    Distinct from the per-hunt bosses already carried on `hunts[].bossKey`:
    those 42 spawn inside a hunt, these 96 are standalone encounters. The two
    sets do not overlap. Both point into the monster table by `bossKey`, so
    stats and loot come from monsters.json - what lives here is the roster
    metadata (display name, minLevel, summons, rarity).

    Declared as a literal and then extended with a second batch:

        const Ga = [{id:"oberon",...}, ...];
        Ga.push({id:"shadowpelt",...,rarity:"archfoe"}, ...);

    Taking only the literal would silently miss the pushed entries, so both
    are collected.
    """
    m = re.search(
        r'(?<![\w$.])(\w+)=(\[\{id:"[^"]+",name:"[^"]+",minLevel:\d+,bossKey:)', s
    )
    if not m:
        raise SystemExit("boss roster not found - bundle shape changed")
    name = m.group(1)
    literal = match_literal(s, m.start(2))

    pushes = []
    for p in re.finditer(r"(?<![\w$.])" + name + r"\.push\(", s):
        depth, i = 0, p.end() - 1
        while i < len(s):
            c = s[i]
            if c in "\"'`":
                q = c
                i += 1
                while s[i] != q:
                    i += 2 if s[i] == "\\" else 1
            elif c == "(":
                depth += 1
            elif c == ")":
                depth -= 1
                if depth == 0:
                    break
            i += 1
        pushes.append(s[p.end() : i])
    return literal, pushes


def locate_items(s):
    """
    Recover the *runtime* item table, not the small hand-written value table.

    The client keeps items in two layers and merges them at start-up:

        CATALOG  ~9.7k entries, the Cyclopedia table. Keyed by name, holds the
                 real stats: id, slot, wt, atk/elementAtk, def/arm, level, vocs,
                 skills, absorb, imb{slots,cats}, augments, ...
        VALUES   ~195 entries. Only the things the catalog has no opinion on:
                 value, color, abbr, missile, hitEffect, goldCost, area,
                 stackable, breakChance, quiver.

        for (const [t, e] of Object.entries(CATALOG)) {
          const a = VALUES[t];
          ...
          VALUES[t] = { value: a?.value || P1[t] || P2[t] || P3[t] || 0, ... }
        }

    The merge is what the game actually plays with, and the catalog wins on
    every combat stat, so extracting VALUES alone (as this script used to)
    yields a table that is both 50x too small and wrong for ~30 items.

    Returns (catalog_name, values_name, price_names, merge_src) - all recovered
    from the merge expression itself, never hardcoded.
    """
    m = re.search(
        r"for\(const\[(\w+),(\w+)\]of Object\.entries\((\w+)\)\)\{const (\w+)=(\w+)\[\1\]",
        s,
    )
    if not m:
        raise SystemExit("item merge loop not found - bundle shape changed")
    catalog, values = m.group(3), m.group(5)

    # value: a?.value || P1[t] || P2[t] || P3[t] || 0   - the price fallbacks.
    p = re.search(
        r"value:\w+\?\.value(?:\|\|(\w+)\[\w+\])(?:\|\|(\w+)\[\w+\])?"
        r"(?:\|\|(\w+)\[\w+\])?\|\|0",
        s[m.start() : m.start() + 4000],
    )
    if not p:
        raise SystemExit("price fallback chain not found - bundle shape changed")
    prices = [g for g in p.groups() if g]

    # Take the merge verbatim rather than reimplementing it: from the skills
    # helper that folds sword/axe/club into `melee`, through the ammo fixup.
    start = re.search(r"function \w+\(\w+\)\{if\(!\w+\)return;const\{sword:", s)
    end = re.search(
        r'for\(const \w+ of Object\.values\(' + values + r'\)\)'
        r'\w+\.slot==="ammo"&&\(\w+\.vocs=\["paladin"\]\);',
        s,
    )
    if not start or not end or not (start.start() < m.start() < end.end()):
        raise SystemExit("merge block not found - bundle shape changed")

    return catalog, values, prices, s[start.start() : end.end()]


def locate_spells(s):
    """
    The spell book: one contiguous array of 107 rows, largest inter-row gap 252
    bytes, spanning ~20 KB.

    Located by the shape of its first row rather than by the minified name it is
    assigned to, because `words` + `name` + `imageId` in that order is unique to
    a spell literal:

        const vi = [{words:"exura",name:"Light Healing",imageId:6,vocs:[...],
                     level:8,mana:20,cd:1e3,type:"heal",effect:13,
                     heal:(e,t)=>[...]}, ...]

    `dmg` and `heal` are arrow functions, not data. They are dropped rather than
    stringified - the damage formula belongs to roadmap 43/44, and JSON.stringify
    discards them for free when the literal is evaluated.

    There is no `group` and no `gcd` on a row: group cooldowns are global, and
    the client derives the group from `type` at read time. Deriving it is the
    seeder's job, so what lands in the file is `type` verbatim.
    """
    m = re.search(r'=(\[\{words:"[^"]+",name:"[^"]+",imageId:)', s)
    if not m:
        raise SystemExit("spell array not found - bundle shape changed")
    return literal_after(s, m.start(1))


def locate_imbuements(s):
    """
    The 22 imbuements, their categories and their per-tier values:

        const Ig = ["Basic","Intricate","Powerful"], rb = [7500,6e4,25e4], sI = 5,
              lI = [{key:"vampirism",name:"Vampirism",cat:"life leech",
                     kind:"leech-life",values:[5,10,25],icons:[46,47,48]}, ...]

    `key` is the natural key: it is exactly what the character API reports as an
    applied imbuement's id, so `<key>:<tier>` joins a seeded row to an observed
    one. Note `dragonhide`, not `dragon hide` - the display name is not the key.

    `cat` is the string an item's `imb.cats` lists, and `values` is indexed by
    tier. The tier ladder, its gold costs and Strike's flat crit-chance bonus sit
    beside the array as three consts and are recovered from the same expression.

    Duration is *not* in the bundle - it is server-side, reported per applied
    imbuement as `msRemaining`. docs/knowledge-base/wiki/03-imbuements.md documents 24h of hunt time
    at every tier, which is what the caller stamps on.
    """
    m = re.search(
        r'=\[("Basic","Intricate","Powerful")\],(\w+)=(\[[\d.e,]+\]),(\w+)=(\d+),'
        r'(\w+)=(\[\{key:"[^"]+",name:"[^"]+",cat:)',
        s,
    )
    if not m:
        raise SystemExit("imbuement table not found - bundle shape changed")

    return {
        "tiers": ["basic", "intricate", "powerful"],
        "tier_costs": m.group(3),
        "crit_chance_bonus": int(m.group(5)),
        "literal": match_literal(s, m.start(7)),
    }


def eval_js(base, override, hunts, items, bosses, spells, imbuements):
    """Evaluate the literals in node and emit plain JSON."""
    catalog_name, values_name, price_names, merge_src, literals = items
    decls = "\n".join(f"const {n} = {lit};" for n, lit in literals.items())
    boss_lit, boss_pushes = bosses
    boss_src = "\n".join(f"BOSSES.push({a});" for a in boss_pushes)
    script = f"""
const BASE = {base};
const OVERRIDE = {override};
const HUNTS = {hunts};
const BOSSES = {boss_lit};
{boss_src}
// `dmg` / `heal` are closures; JSON.stringify drops them, which is what we want.
const SPELLS = {spells};
const IMBUEMENTS = {imbuements["literal"]};
const IMBUEMENT_TIER_COSTS = {imbuements["tier_costs"]};

// The two item layers plus the price-fallback tables, declared under their
// own minified names so the merge below can run verbatim.
{decls}
{merge_src}
const ITEMS = {values_name};   // mutated in place by the merge
const CATALOG_SIZE = Object.keys({catalog_name}).length;

// Same shallow merge the client performs: OVERRIDE wins key-by-key.
const monsters = Object.fromEntries(Object.entries(BASE).map(([k, a]) => {{
  const o = OVERRIDE[a.name.toLowerCase()] ?? {{}};
  return [k, {{ ...a, ...o }}];
}}));

// Rarity is optional in the roster; the client falls back to monster hp with
// these thresholds, so materialise what the Bosstiary actually displays.
const bosses = BOSSES.map((b) => {{
  const hp = monsters[b.bossKey]?.hp ?? 0;
  const derived = hp < 5e4 ? "bane" : hp < 3e5 ? "archfoe" : "nemesis";
  return {{ ...b, rarity: b.rarity ?? derived, rarityDerived: !b.rarity }};
}});

process.stdout.write(JSON.stringify({{
  monsters,
  hunts: HUNTS,
  items: ITEMS,
  bosses,
  spells: SPELLS,
  imbuements: IMBUEMENTS,
  imbuement_tier_costs: IMBUEMENT_TIER_COSTS,
  _catalog_size: CATALOG_SIZE,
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

    imbuements = locate_imbuements(src)
    catalog_name, values_name, price_names, merge_src = locate_items(src)
    literals = {
        name: biggest_literal(src, name)
        for name in [catalog_name, values_name, *price_names]
    }
    data = eval_js(
        base,
        override,
        hunts,
        (catalog_name, values_name, price_names, merge_src, literals),
        locate_bosses(src),
        locate_spells(src),
        imbuements,
    )

    # The spell book is one contiguous array; a count far from 107 means the
    # locator matched a fragment rather than the table.
    if not 100 <= len(data["spells"]) <= 130:
        raise SystemExit(f"spells={len(data['spells'])} - locator found a fragment, not the table")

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
    (DATA / "bosses.json").write_text(
        json.dumps({**meta, "bosses": data["bosses"]}, indent=1, ensure_ascii=False)
    )
    (DATA / "spells.json").write_text(
        json.dumps({**meta, "spells": data["spells"]}, indent=1, ensure_ascii=False)
    )
    (DATA / "imbuements.json").write_text(
        json.dumps(
            {
                **meta,
                "tiers": imbuements["tiers"],
                "tier_costs": data["imbuement_tier_costs"],
                # Strike's crit chance, flat across every tier - the one effect the
                # per-tier `values` array does not express.
                "crit_chance_bonus": imbuements["crit_chance_bonus"],
                # Not in the bundle: the server reports `msRemaining` per applied
                # imbuement. 24h of hunt time, per docs/knowledge-base/wiki/03-imbuements.md.
                "duration_ms": 24 * 60 * 60 * 1000,
                "imbuements": data["imbuements"],
            },
            indent=1,
            ensure_ascii=False,
        )
    )
    (DATA / "resist-table-conflicts.json").write_text(
        json.dumps({**meta, "conflicts": disagree}, indent=1, ensure_ascii=False)
    )

    print(
        f"monsters={len(data['monsters'])} hunts={len(data['hunts'])} "
        f"items={len(data['items'])} (catalog={data['_catalog_size']}) "
        f"bosses={len(data['bosses'])} spells={len(data['spells'])} "
        f"imbuements={len(data['imbuements'])} "
        f"resist_conflicts={len(disagree)}",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
