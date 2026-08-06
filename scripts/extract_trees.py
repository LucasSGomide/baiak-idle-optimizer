#!/usr/bin/env python3
"""
Extract all five vocation talent trees from the Baiak Idle client bundle into
.claude/skills/tibia-idle-build/scripts/nodes.json (the file buildcode.py reads).

    python3 scripts/extract_trees.py                    # fetch live bundle
    python3 scripts/extract_trees.py --bundle f.js      # use a local copy
    python3 scripts/extract_trees.py --check            # diff against nodes.json, write nothing

The bundle is minified and its hash changes on every deploy, so the trees are
located by *code shape* — the `{voc:"<name>",nodes:[...]}` literal the tree
registry is built from — never by a name or offset. Bundle fetching is reused
from extract_catalog.py.

Read-only against the site: fetches one public static asset, sends no credentials.
"""

import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract_catalog import fetch, find_bundle_url, literal_after  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
NODES = ROOT / ".claude/skills/tibia-idle-build/scripts/nodes.json"

VOC_LETTER = {"knight": "K", "paladin": "P", "sorcerer": "S", "druid": "D", "monk": "M"}

# The seven elements, in the order the bundle's Ma() helper writes them. A
# per-element map covering all seven is the "Protect All" / "all elements" case.
ELEMENTS = ["physical", "energy", "earth", "fire", "ice", "holy", "death"]


def locate_trees(s):
    """Return {voc_name: js_array_literal} for every tree in the bundle."""
    out = {}
    for m in re.finditer(r'\{voc:"(\w+)",nodes:', s):
        out[m.group(1)] = literal_after(s, m.end() - 1)
    if set(out) != set(VOC_LETTER):
        raise SystemExit(
            f"expected trees for {sorted(VOC_LETTER)}, found {sorted(out)} "
            "- bundle shape changed"
        )
    return out


def eval_js(trees):
    """Evaluate the tree literals in node so JS shorthand and the Ma() helper resolve."""
    script = (
        "const Ma = t => ({" + ",".join(f"{e}:t" for e in ELEMENTS) + "});\n"
        + "const trees = {"
        + ",".join(f"{json.dumps(v)}:{lit}" for v, lit in trees.items())
        + "};\nprocess.stdout.write(JSON.stringify(trees));\n"
    )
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


def flatten_effects(per):
    """
    Flatten the bundle's nested `per` map into buildcode.py's flat per_rank keys.

    elementDmgPct:{fire:2}  -> dmg_fire: 2
    absorbPct:{holy:.5}     -> absorb_holy: .5
    absorbPct:Ma(.15)       -> absorb_all: .15   (all seven elements, equal value)
    """
    out = {}
    for key, val in (per or {}).items():
        if key in ("elementDmgPct", "absorbPct"):
            prefix = "dmg" if key == "elementDmgPct" else "absorb"
            vals = set(val.values())
            if set(val) == set(ELEMENTS) and len(vals) == 1:
                out[f"{prefix}_all"] = vals.pop()
            else:
                for el, v in val.items():
                    out[f"{prefix}_{el}"] = v
        elif isinstance(val, dict):
            raise SystemExit(f"unhandled nested effect key '{key}': {val}")
        else:
            out[key] = val
    return out


# A `special` mechanic is folded into per_rank as `special_<key>` so buildcode.py's
# totals() sums it like any other stat (per-rank for smalls, once for notables) —
# which is what stacking Double Shot I/II/III or Cleaving Strikes I/II/III means.
# gift_of_life is the exception: its value is a *cooldown in seconds*, not an amount
# to add up, so it is flagged as 1 and the real value kept in the `special` field.
FLAG_SPECIALS = {"gift_of_life"}


def special_effect(special):
    key, val = special["key"], special["value"]
    return {f"special_{key}": 1 if key in FLAG_SPECIALS else val}


def node_cost(node, rank):
    """Cumulative cost to reach `rank`; rank r costs r * cost. Mirrors buildcode.py."""
    if rank <= 0:
        return 0
    if node["kind"] == "notable":
        return node["cost"]
    return node["cost"] * rank * (rank + 1) // 2


def convert(voc_name, raw_nodes):
    nodes = {}
    for n in raw_nodes:
        entry = {
            "name": n["name"],
            "tier": n["tier"],
            "col": n["col"],
            "kind": n["kind"],
            "cost": n["cost"],
            "max": n["maxRank"],
            "req": n.get("requires", []),
            "per_rank": flatten_effects(n.get("per")),
        }
        if "special" in n:
            if entry["per_rank"]:
                raise SystemExit(
                    f"{n['id']} has both `per` and `special` - the flattening assumes "
                    "they are mutually exclusive; revisit special_effect()"
                )
            entry["per_rank"] = special_effect(n["special"])
            entry["special"] = n["special"]
        if n.get("desc"):
            entry["desc"] = n["desc"]
        nodes[n["id"]] = entry

    full = sum(node_cost(n, n["max"]) for n in nodes.values())
    return {
        "name": voc_name.capitalize(),
        "full_tree_cost": full,
        "nodes": nodes,
    }


COMMENT = (
    "Baiak Idle talent tree data for all five vocations, extracted from the game "
    "client bundle by scripts/extract_trees.py (re-run it after a deploy). Node ids "
    "are the app's internal ids; payload order in a build code is these ids sorted "
    "alphabetically. 'per_rank' effects are summed by rank for smalls; notables "
    "apply once. 'absorb_all'/'dmg_all' mean all seven elements at that value. "
    "Prose reference: docs/knowledge-base/wiki/05-arvore-de-talentos.md."
)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bundle", help="path to a local bundle copy")
    ap.add_argument(
        "--check",
        action="store_true",
        help="report differences against the existing nodes.json and write nothing",
    )
    args = ap.parse_args()

    if args.bundle:
        src = Path(args.bundle).read_text(encoding="utf-8", errors="replace")
        origin = args.bundle
    else:
        origin = find_bundle_url()
        print(f"bundle: {origin}", file=sys.stderr)
        src = fetch(origin)

    raw = eval_js(locate_trees(src))
    out = {"_comment": COMMENT, "_source": origin}
    for voc_name, letter in VOC_LETTER.items():
        tree = convert(voc_name, raw[voc_name])
        out[letter] = tree
        print(
            f"{letter} {tree['name']:<9} nodes={len(tree['nodes']):>3} "
            f"full_tree_cost={tree['full_tree_cost']}",
            file=sys.stderr,
        )

    if args.check:
        old = json.loads(NODES.read_text())
        for letter in VOC_LETTER.values():
            if letter not in old:
                print(f"{letter}: absent from nodes.json (would be added)")
                continue
            a, b = old[letter], out[letter]
            if a.get("nodes") == b["nodes"]:
                print(f"{letter}: nodes identical")
            else:
                ids_a, ids_b = set(a["nodes"]), set(b["nodes"])
                print(f"{letter}: DIFFERS  only-old={sorted(ids_a - ids_b)} only-new={sorted(ids_b - ids_a)}")
                for nid in sorted(ids_a & ids_b):
                    if a["nodes"][nid] != b["nodes"][nid]:
                        print(f"    {nid}:\n      old {a['nodes'][nid]}\n      new {b['nodes'][nid]}")
            if a.get("full_tree_cost") != b["full_tree_cost"]:
                print(f"{letter}: full_tree_cost {a.get('full_tree_cost')} -> {b['full_tree_cost']}")
        return 0

    NODES.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {NODES.relative_to(ROOT)}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
