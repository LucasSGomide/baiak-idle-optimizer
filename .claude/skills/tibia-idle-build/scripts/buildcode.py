#!/usr/bin/env python3
"""
Baiak Idle build validator + code generator.

Encodes/decodes the simulator's "Codigo da Build" and validates an allocation
against the point budget, per-node max ranks, and prerequisite chains.

Usage:
  # validate an allocation and emit the import code
  ./buildcode.py encode --voc P --level 171 --ranks ranks.json
  ./buildcode.py encode --voc P --level 171 --ranks '{"p_might":6,"p_caldera":1}'

  # read an existing code back into named nodes
  ./buildcode.py decode BT1-P171-02000810002000060061...

  # confirm the encoder still reproduces a known-good code
  ./buildcode.py selftest

Code format (from docs/knowledge-base/wiki/05-arvore-de-talentos.md):
  BT1-<VOC><LEVEL>-<PAYLOAD>
  VOC     one of K P S D M
  LEVEL   decimal digits, or "F" for "all points unlocked"
  PAYLOAD one hex digit per node, nodes sorted alphabetically by internal id,
          trailing zeros stripped
"""

import argparse
import json
import os
import re
import sys

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "nodes.json")

# A real code exported by the simulator, used by selftest to prove the node
# ordering and encoder are still correct. Corresponds to docs/knowledge-base/builds/ed-163-damage-heal-duo.md.
KNOWN_GOOD = {
    "code": "BT1-D147-0300103000100100004022004800003000003",
    "voc": "D",
    "level": 147,
    "ranks": {
        "d_nature": 8, "d_winterheart": 3, "d_ice": 4, "d_earth": 3,
        "d_mending": 4, "d_lifebloom": 2, "d_grove": 1, "d_bark": 3,
        "d_leech": 2, "d_spring": 3, "d_frostbite": 1, "d_crit": 1,
    },
}


def load(voc):
    with open(DATA) as f:
        data = json.load(f)
    if voc not in data:
        sys.exit(f"error: no tree data for vocation '{voc}' (have: {sorted(k for k in data if not k.startswith('_'))})")
    return data[voc]


def rank_cost(cost_per_rank, rank):
    """Cumulative cost to reach `rank`. Rank r costs r * cost, so the total is
    cost * r(r+1)/2. Notables are single-rank and just cost their fixed price."""
    return cost_per_rank * rank * (rank + 1) // 2


def node_cost(node, rank):
    if rank <= 0:
        return 0
    if node["kind"] == "notable":
        return node["cost"]
    return rank_cost(node["cost"], rank)


def validate(tree, ranks, budget):
    """Returns (errors, warnings, total_spent). Errors make the build illegal."""
    nodes = tree["nodes"]
    errors, warnings = [], []
    total = 0

    for nid, rank in ranks.items():
        if nid not in nodes:
            errors.append(f"unknown node id '{nid}'")
            continue
        n = nodes[nid]
        if rank < 0:
            errors.append(f"{n['name']} ({nid}): negative rank {rank}")
            continue
        if rank > n["max"]:
            errors.append(f"{n['name']} ({nid}): rank {rank} exceeds max {n['max']}")
            continue
        total += node_cost(n, rank)

    # Prereqs are ANY-of: a node unlocks if >=1 rank is held in AT LEAST ONE of its
    # `req` nodes. Verified against a real in-game Paladin build (2026-07-24) that holds
    # Marksman without Positional Tactics, Volley without Sharpshooter, Zealot without
    # Divine Grace and Relentless without Crusader. docs/knowledge-base/wiki/05 claimed all-of; it was wrong.
    for nid, rank in ranks.items():
        if nid not in nodes or rank <= 0:
            continue
        req = nodes[nid]["req"]
        if req and not any(ranks.get(r, 0) > 0 for r in req):
            names = " or ".join(nodes[r]["name"] if r in nodes else r for r in req)
            errors.append(
                f"{nodes[nid]['name']} ({nid}) requires >=1 rank in {names}"
            )

    if total > budget:
        errors.append(f"over budget: {total} points spent, {budget} available")
    elif total < budget:
        warnings.append(f"{budget - total} point(s) unspent ({total}/{budget})")

    return errors, warnings, total


def totals(tree, ranks):
    """Sum per-rank effects across the allocation."""
    nodes = tree["nodes"]
    out = {}
    for nid, rank in ranks.items():
        if nid not in nodes or rank <= 0:
            continue
        n = nodes[nid]
        mult = 1 if n["kind"] == "notable" else rank
        for k, v in n["per_rank"].items():
            out[k] = round(out.get(k, 0) + v * mult, 4)
    return dict(sorted(out.items()))


def encode(tree, voc, level, ranks):
    nodes = tree["nodes"]
    payload = "".join(
        format(min(max(0, ranks.get(nid, 0)), nodes[nid]["max"]), "x")
        for nid in sorted(nodes)
    ).rstrip("0").upper()
    return f"BT1-{voc}{level}-{payload}"


def decode(code):
    m = re.match(r"^BT1-([KPSDM])(F|\d{1,7})-([0-9A-Fa-f]*)$", code.strip())
    if not m:
        sys.exit("error: not a valid build code (expected BT1-<VOC><LEVEL>-<PAYLOAD>)")
    voc, level, payload = m.group(1), m.group(2), m.group(3)
    tree = load(voc)
    ids = sorted(tree["nodes"])
    if len(payload) > len(ids):
        sys.exit(f"error: payload has {len(payload)} digits but {tree['name']} has {len(ids)} nodes")
    ranks = {}
    for i, ch in enumerate(payload):
        r = int(ch, 16)
        if r > 0:
            ranks[ids[i]] = min(r, tree["nodes"][ids[i]]["max"])
    return voc, level, tree, ranks


def report(tree, voc, level, ranks, budget):
    errors, warnings, total = validate(tree, ranks, budget)
    nodes = tree["nodes"]

    print(f"{tree['name']} — level {level} — {total}/{budget} points\n")
    rows = sorted(ranks.items(), key=lambda kv: (-node_cost(nodes[kv[0]], kv[1]), nodes[kv[0]]["name"])
                  if kv[0] in nodes else (0, kv[0]))
    print(f"{'Node':<22} {'Rank':>5} {'Cost':>5}  Effect")
    print("-" * 78)
    for nid, rank in rows:
        if nid not in nodes or rank <= 0:
            continue
        n = nodes[nid]
        mult = 1 if n["kind"] == "notable" else rank
        eff = ", ".join(f"{k} +{round(v * mult, 2)}" for k, v in n["per_rank"].items())
        label = n["name"] + (" *" if n["kind"] == "notable" else "")
        print(f"{label:<22} {rank:>5} {node_cost(n, rank):>5}  {eff}")

    print("\nTotals:")
    for k, v in totals(tree, ranks).items():
        print(f"  {k:<24} +{v}")

    for w in warnings:
        print(f"\nWARNING: {w}")
    if errors:
        print("\nINVALID BUILD:")
        for e in errors:
            print(f"  - {e}")
        return 1

    print(f"\nImport code:\n{encode(tree, voc, level, ranks)}")
    print("\nPaste into 'Carregar de um codigo' and confirm the point total before paying for a respec.")
    return 0


def selftest():
    tree = load(KNOWN_GOOD["voc"])
    got = encode(tree, KNOWN_GOOD["voc"], KNOWN_GOOD["level"], KNOWN_GOOD["ranks"])
    ok = got == KNOWN_GOOD["code"]
    print(f"expected: {KNOWN_GOOD['code']}")
    print(f"got:      {got}")
    if not ok:
        print("\nFAIL — node ordering or encoder is wrong. Do not trust generated codes.")
        return 1
    _, _, _, back = decode(KNOWN_GOOD["code"])
    if back != KNOWN_GOOD["ranks"]:
        print(f"\nFAIL — decode round-trip mismatch: {back}")
        return 1
    print("\nPASS — encoder, decoder and node ordering all agree with a real exported code.")
    return 0


def parse_ranks(arg):
    if os.path.exists(arg):
        with open(arg) as f:
            return json.load(f)
    try:
        return json.loads(arg)
    except json.JSONDecodeError:
        sys.exit(f"error: --ranks is neither a readable file nor valid JSON: {arg}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    e = sub.add_parser("encode", help="validate an allocation and emit its build code")
    e.add_argument("--voc", required=True, choices=["K", "P", "S", "D", "M"])
    e.add_argument("--level", required=True, help="character level, or F for full unlock")
    e.add_argument("--ranks", required=True, help="JSON file path or inline JSON of {node_id: rank}")
    e.add_argument("--budget", type=int, help="override point budget (default: level)")

    d = sub.add_parser("decode", help="expand a build code into named nodes")
    d.add_argument("code")

    sub.add_parser("selftest", help="verify the encoder against a known-good exported code")

    args = ap.parse_args()

    if args.cmd == "selftest":
        return selftest()

    if args.cmd == "decode":
        voc, level, tree, ranks = decode(args.code)
        budget = int(level) if level != "F" else sum(
            node_cost(tree["nodes"][n], tree["nodes"][n]["max"]) for n in tree["nodes"]
        )
        return report(tree, voc, level, ranks, budget)

    tree = load(args.voc)
    budget = args.budget if args.budget is not None else (
        int(args.level) if args.level != "F" else tree["full_tree_cost"]
    )
    return report(tree, args.voc, args.level, parse_ranks(args.ranks), budget)


if __name__ == "__main__":
    sys.exit(main())
