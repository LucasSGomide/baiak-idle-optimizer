#!/usr/bin/env python3
"""
Rank hunts for a specific party using the extracted catalog.

Run scripts/extract_catalog.py first.

    python3 scripts/rank_hunts.py --level 154
    python3 scripts/rank_hunts.py --level 154 --compare   # ice vs earth side by side
    python3 scripts/rank_hunts.py --all                   # ignore the level gate

The party's damage mix is DEFAULT_MIX below and is measured, not assumed.
Conclusions for the current party live in docs/knowledge-base/party.md; the method is in docs/knowledge-base/wiki/10.

Resistance convention (confirmed against known Tibia monsters - dragons are
ice:-10/earth:80, undead dragon holy:-25):
    positive = % damage REDUCED   negative = % EXTRA damage taken   absent = 0
    damage multiplier = 1 - resist/100
"""

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

ELEMENTS = ["physical", "holy", "ice", "earth", "fire", "energy", "death"]

# The party's damage mix: share of total party damage dealt in each element.
# MEASURED, not assumed - the 2026-07-25 Glooth baseline capture, 11,598
# combat entries. The paladin is 34.2% of party damage, split holy 65 / physical
# 35; the druid is the remaining 65.8% and its element is the --druid flag.
#
# Re-measure after a respec or a weapon change rather than editing this by feel.
# See party.md. Rankings are not very sensitive to small errors here, because
# monsters resist elements in groups.
DEFAULT_MIX = {"physical": 0.118, "holy": 0.224}  # paladin; druid gets the rest


def load():
    m = json.loads((DATA / "monsters.json").read_text())["monsters"]
    h = json.loads((DATA / "hunts.json").read_text())["hunts"]
    i = json.loads((DATA / "items.json").read_text())["items"]
    return m, h, i


def load_multipliers():
    """
    Live server-side stat multipliers from adminConfig.monsterMult (100 = base).
    The client bundle stores *base* stats; the server scales them. Run
    scripts/fetch_server_config.py to refresh.

    These are uniform across regular monsters, so they do not reorder any
    ranking - but they change the absolute effective-HP numbers by 2x, which
    decides whether you are damage-capped or spawn-capped.
    """
    path = DATA / "server-config.json"
    if not path.exists():
        return None
    cfg = json.loads(path.read_text()).get("adminConfig.monsterMult", {}).get("config")
    return (cfg or {}).get("monster")


def mult(monster, element):
    """Damage multiplier we get against this monster with this element."""
    return 1.0 - (monster.get("resist") or {}).get(element, 0) / 100.0


def expected_gold(monster, items):
    """
    Expected gold per kill from loot whose value the client knows.
    chance is out of 100_000; `max` means a uniform 1..max stack.
    Returns (gold, coverage) where coverage is the share of drops we can price.
    """
    total = 0.0
    priced = unpriced = 0
    for drop in monster.get("loot") or []:
        name = drop.get("name")
        entry = items.get(name)
        p = drop.get("chance", 0) / 100_000.0
        qty = (drop["max"] + 1) / 2 if drop.get("max") else 1
        if entry and isinstance(entry.get("value"), (int, float)):
            total += p * qty * entry["value"]
            priced += 1
        else:
            unpriced += 1
    cov = priced / (priced + unpriced) if (priced + unpriced) else 1.0
    return total, cov


def hunt_stats(hunt, monsters, items, mix, mult_cfg=None):
    mult_cfg = mult_cfg or {}
    hp_mul = mult_cfg.get("hp", 100) / 100.0
    exp_mul = mult_cfg.get("exp", 100) / 100.0
    atk_mul = mult_cfg.get("atk", 100) / 100.0

    keys = hunt["monsters"]
    weights = hunt.get("weights") or [1] * len(keys)
    tw = sum(weights)
    shares = [w / tw for w in weights]

    hp = exp = gold = cov = 0.0
    elem_mult = dict.fromkeys(ELEMENTS, 0.0)
    dealt = dict.fromkeys(ELEMENTS, 0.0)  # damage the monsters deal, by element

    for key, share in zip(keys, shares):
        mon = monsters.get(key)
        if not mon:
            continue
        hp += share * mon.get("hp", 0) * hp_mul
        exp += share * mon.get("exp", 0) * exp_mul
        g, c = expected_gold(mon, items)
        gold += share * g
        cov += share * c
        for e in ELEMENTS:
            elem_mult[e] += share * mult(mon, e)
        # Expected damage per ability-cycle, split by element.
        for ab in mon.get("abilities") or []:
            el = ab.get("element")
            if el in dealt:
                avg = (ab.get("min", 0) + ab.get("max", 0)) / 2 * atk_mul
                dealt[el] += share * avg * ab.get("chance", 100) / 100.0

    # Effective HP we must chew through, given our damage mix.
    party_mult = sum(w * elem_mult[e] for e, w in mix.items())
    eff_hp = hp / party_mult if party_mult > 0 else float("inf")

    dealt_total = sum(dealt.values())
    threat = (
        sorted(
            ((v / dealt_total, e) for e, v in dealt.items() if v > 0), reverse=True
        )
        if dealt_total
        else []
    )

    # Throughput ceiling: one spawn per spawnMs, so a party that kills faster
    # than the spawn timer is capped here no matter how much damage it does.
    # This is the regime that matters on hunts far below your level.
    spawn_ms = hunt.get("spawnMs") or 2200
    kills_per_hour = 3_600_000 / spawn_ms

    return {
        "id": hunt["id"],
        "name": hunt["name"],
        "minLevel": hunt["minLevel"],
        "boss": hunt.get("bossKey"),
        "kph": kills_per_hour,
        "xp_ceiling": exp * kills_per_hour,
        "gold_ceiling": gold * kills_per_hour,
        "hp": hp,
        "exp": exp,
        "gold": gold,
        "gold_coverage": cov,
        "party_mult": party_mult,
        "elem_mult": elem_mult,
        "eff_hp": eff_hp,
        "xp_per_ehp": exp / eff_hp if eff_hp else 0,
        "gold_per_ehp": gold / eff_hp if eff_hp else 0,
        "spawnMs": hunt.get("spawnMs"),
        "maxAlive": hunt.get("maxAlive"),
        "threat": threat,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--level", type=int, default=154, help="party's limiting level")
    ap.add_argument("--druid", choices=["ice", "earth"], default="ice",
                    help="the caster's element (default: ice, the settled choice "
                         "- pass 'earth' or --compare to revisit it)")
    ap.add_argument("--compare", action="store_true",
                    help="report both ice and earth instead of just --druid")
    ap.add_argument("--all", action="store_true", help="ignore the level gate")
    ap.add_argument("--top", type=int, default=12)
    args = ap.parse_args()

    monsters, hunts, items = load()
    mult_cfg = load_multipliers()
    if mult_cfg:
        print("live server multipliers applied (100 = base): "
              + "  ".join(f"{k}={v}%" for k, v in mult_cfg.items()))
    else:
        print("WARNING: data/server-config.json missing - using BASE stats from the "
              "bundle, which the live server scales. Run scripts/fetch_server_config.py.")
    scenarios = ["ice", "earth"] if args.compare else [args.druid]

    for druid_el in scenarios:
        mix = dict(DEFAULT_MIX)
        mix[druid_el] = mix.get(druid_el, 0) + (1.0 - sum(DEFAULT_MIX.values()))
        rows = [hunt_stats(h, monsters, items, mix, mult_cfg) for h in hunts]
        if not args.all:
            rows = [r for r in rows if r["minLevel"] <= args.level]

        print(f"\n{'='*100}")
        print(f"DRUID = {druid_el.upper()}   mix: "
              + ", ".join(f"{e} {int(w*100)}%" for e, w in mix.items())
              + (f"   (hunts up to level {args.level})" if not args.all else "  (all hunts)"))
        print("=" * 100)

        for metric, label, note in (
            ("xp_per_ehp", "XP", "damage-capped: you are the bottleneck"),
            ("gold_per_ehp", "PROFIT", "damage-capped: you are the bottleneck"),
            ("xp_ceiling", "XP/h CEILING", "spawn-capped: the hunt is the bottleneck"),
            ("gold_ceiling", "GOLD/h CEILING", "spawn-capped: the hunt is the bottleneck"),
        ):
            print(f"\n-- best for {label} ({note}) --")
            print(f"{'hunt':<24}{'lvl':>5}{'mult':>7}{'hp':>8}{'exp':>8}"
                  f"{'gold':>8}{'xp/ehp':>9}{'xp/h max':>10}{'gp/h max':>10}  threat")
            for r in sorted(rows, key=lambda r: -r[metric])[: args.top]:
                th = ", ".join(f"{e} {p:.0%}" for p, e in r["threat"][:2]) or "-"
                print(f"{r['name'][:23]:<24}{r['minLevel']:>5}{r['party_mult']:>7.2f}"
                      f"{r['hp']:>8.0f}{r['exp']:>8.0f}{r['gold']:>8.0f}"
                      f"{r['xp_per_ehp']:>9.3f}{r['xp_ceiling']:>10.0f}"
                      f"{r['gold_ceiling']:>10.0f}  {th}")

    # Which Protect imbuement, across the reachable hunts.
    print(f"\n{'='*100}\nDAMAGE TAKEN BY ELEMENT (drives the Protect choice)\n{'='*100}")
    mix = dict(DEFAULT_MIX)
    mix[scenarios[0]] = mix.get(scenarios[0], 0) + (1.0 - sum(DEFAULT_MIX.values()))
    rows = [hunt_stats(h, monsters, items, mix, mult_cfg) for h in hunts]
    if not args.all:
        rows = [r for r in rows if r["minLevel"] <= args.level]
    agg = dict.fromkeys(ELEMENTS, 0.0)
    for r in rows:
        for p, e in r["threat"]:
            agg[e] += p
    for e, v in sorted(agg.items(), key=lambda kv: -kv[1]):
        if v:
            print(f"  {e:<10} {v/len(rows):>6.1%} of monster damage, averaged over "
                  f"{len(rows)} reachable hunts")


if __name__ == "__main__":
    main()
