#!/usr/bin/env python3
"""Turn a captured socket session into build numbers.

    # single capture -> JSON + markdown
    python3 tools/socket-capture/report.py captures/2026-07-24T....ndjson -o before.json --md before.md

    # before/after the respec
    python3 tools/socket-capture/report.py --diff before.json after.json

Input is the NDJSON written by sink.py. Only `combatlog` messages are analysed; every other message
type is counted so you can see what else the socket carries.

Answers, per the report spec in roadmap.md item 1:
  * damage by actor and share of party damage
  * damage by element per actor (the auto-attack vs spell split)
  * measured crit rate and fatal/Onslaught proc rate
  * damage taken grouped by element (which Protect imbuement to run)
  * whether crit:true ever appears on a holy line (do crits apply to spells?)
  * whether an earth hit ever landed on a glooth bandit (immunity OVERRIDE vs REPLACE)
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

SPELL_ELEMENTS = ("holy", "fire", "ice", "earth", "energy", "death")
IMMUNITY_PROBE = ("glooth", "earth")  # foe substring, element — see wiki/10


def load_events(path: Path) -> list[dict]:
    events = []
    with path.open(encoding="utf-8") as fh:
        for lineno, line in enumerate(fh, 1):
            line = line.strip()
            if not line:
                continue
            try:
                events.append(json.loads(line))
            except json.JSONDecodeError as exc:
                print(f"warning: {path.name}:{lineno} unparseable ({exc})", file=sys.stderr)
    return events


def foe_name(entry: dict) -> str:
    foe = entry.get("foe")
    if isinstance(foe, dict):
        return str(foe.get("name") or foe.get("voc") or foe.get("kind") or "?")
    return str(foe or "?")


def analyse(events: list[dict]) -> dict:
    entries: list[tuple[int, dict]] = []   # (timestamp, combatlog entry)
    message_types = Counter()
    meta = []

    for ev in events:
        kind = ev.get("kind")
        if kind == "meta":
            meta.append(ev)
            continue
        if kind != "msg":
            message_types[f"<{kind}>"] += 1
            continue
        mtype = ev.get("type", "?")
        message_types[mtype] += 1
        if mtype != "combatlog":
            continue
        payload = ev.get("payload")
        if isinstance(payload, list):
            for entry in payload:
                if isinstance(entry, dict):
                    entries.append((ev.get("t", 0), entry))

    dealt = defaultdict(lambda: {
        "damage": 0, "hits": 0, "crits": 0, "fatals": 0, "kills": 0,
        "by_element": defaultdict(lambda: {"damage": 0, "hits": 0, "crits": 0, "fatals": 0}),
    })
    taken = defaultdict(lambda: {
        "hp": 0, "mana": 0, "hits": 0, "crits": 0,
        "by_element": defaultdict(lambda: {"hp": 0, "mana": 0, "hits": 0}),
        "by_foe": defaultdict(int),
    })
    # The five `k` values are the complete set, verified against the bundle's combatlog formatter.
    healed = defaultdict(lambda: {"self_amount": 0, "self_count": 0,
                                  "other_amount": 0, "other_count": 0,
                                  "by_target": defaultdict(lambda: {"amount": 0, "count": 0})})
    potions = defaultdict(lambda: {"hp_amount": 0, "hp_count": 0, "mana_amount": 0, "mana_count": 0})
    kills = Counter()
    damage_to_foe = Counter()
    immunity_hits = []
    unknown_kinds = Counter()

    times = [t for t, _ in entries if t]

    for _t, e in entries:
        k = e.get("k")
        actor = str(e.get("voc") or "?")
        element = str(e.get("el") or "unknown")
        amount = e.get("amount") or 0

        if k == "dealt":
            row = dealt[actor]
            row["damage"] += amount
            row["hits"] += 1
            row["crits"] += bool(e.get("crit"))
            row["fatals"] += bool(e.get("fatal"))
            row["kills"] += bool(e.get("killed"))
            el = row["by_element"][element]
            el["damage"] += amount
            el["hits"] += 1
            el["crits"] += bool(e.get("crit"))
            el["fatals"] += bool(e.get("fatal"))

            name = foe_name(e)
            damage_to_foe[name] += amount
            if e.get("killed"):
                kills[name] += 1

            probe_foe, probe_el = IMMUNITY_PROBE
            if element == probe_el and probe_foe in name.lower():
                immunity_hits.append({"foe": name, "amount": amount, "actor": actor})

        elif k == "taken":
            row = taken[actor]
            hp = e.get("hp") or 0
            mana = e.get("mana") or 0
            row["hp"] += hp
            row["mana"] += mana
            row["hits"] += 1
            row["crits"] += bool(e.get("crit"))
            el = row["by_element"][element]
            el["hp"] += hp
            el["mana"] += mana
            el["hits"] += 1
            row["by_foe"][foe_name(e)] += hp + mana

        elif k == "healSelf":
            healed[actor]["self_amount"] += amount
            healed[actor]["self_count"] += 1

        elif k == "healOther":
            row = healed[actor]
            row["other_amount"] += amount
            row["other_count"] += 1
            tgt = row["by_target"][str(e.get("target") or "?")]
            tgt["amount"] += amount
            tgt["count"] += 1

        elif k == "potion":
            row = potions[actor]
            if e.get("mana"):
                row["mana_amount"] += amount
                row["mana_count"] += 1
            else:
                row["hp_amount"] += amount
                row["hp_count"] += 1
        else:
            unknown_kinds[str(k)] += 1

    total_damage = sum(r["damage"] for r in dealt.values())
    duration_s = round((max(times) - min(times)) / 1000, 1) if len(times) > 1 else 0.0

    # crit-on-spells: does crit:true ever land on a non-physical element?
    crit_by_element = defaultdict(lambda: {"hits": 0, "crits": 0})
    for row in dealt.values():
        for element, el in row["by_element"].items():
            crit_by_element[element]["hits"] += el["hits"]
            crit_by_element[element]["crits"] += el["crits"]

    def finish_dealt(actor: str, row: dict) -> dict:
        out = {
            "damage": row["damage"],
            "hits": row["hits"],
            "crits": row["crits"],
            "fatals": row["fatals"],
            "kills": row["kills"],
            "share_pct": round(100 * row["damage"] / total_damage, 2) if total_damage else 0.0,
            "crit_rate_pct": round(100 * row["crits"] / row["hits"], 2) if row["hits"] else 0.0,
            "fatal_rate_pct": round(100 * row["fatals"] / row["hits"], 2) if row["hits"] else 0.0,
            "dps": round(row["damage"] / duration_s, 1) if duration_s else None,
            "by_element": {},
        }
        for element, el in sorted(row["by_element"].items(), key=lambda kv: -kv[1]["damage"]):
            out["by_element"][element] = {
                "damage": el["damage"],
                "hits": el["hits"],
                "share_of_actor_pct": round(100 * el["damage"] / row["damage"], 2) if row["damage"] else 0.0,
                "crit_rate_pct": round(100 * el["crits"] / el["hits"], 2) if el["hits"] else 0.0,
                "fatal_rate_pct": round(100 * el["fatals"] / el["hits"], 2) if el["hits"] else 0.0,
            }
        return out

    def finish_taken(row: dict) -> dict:
        return {
            "hp": row["hp"],
            "mana_absorbed": row["mana"],
            "hits": row["hits"],
            "incoming_crits": row["crits"],
            "incoming_crit_rate_pct": round(100 * row["crits"] / row["hits"], 2) if row["hits"] else 0.0,
            "by_element": {
                el: {
                    "hp": v["hp"],
                    "mana_absorbed": v["mana"],
                    "hits": v["hits"],
                    "share_of_hp_pct": round(100 * v["hp"] / row["hp"], 2) if row["hp"] else 0.0,
                }
                for el, v in sorted(row["by_element"].items(), key=lambda kv: -kv[1]["hp"])
            },
            "by_foe": dict(sorted(row["by_foe"].items(), key=lambda kv: -kv[1])[:15]),
        }

    spell_crits = {
        el: v for el, v in crit_by_element.items() if el in SPELL_ELEMENTS and v["crits"] > 0
    }

    return {
        "window": {
            "entries": len(entries),
            "duration_s": duration_s,
            "start_ms": min(times) if times else None,
            "end_ms": max(times) if times else None,
            "sockets": [m for m in meta if m.get("event") == "ws-open"],
        },
        "message_types": dict(message_types.most_common()),
        "party": {
            "total_damage": total_damage,
            "dps": round(total_damage / duration_s, 1) if duration_s else None,
            "crit_rate_pct": round(
                100 * sum(r["crits"] for r in dealt.values()) / sum(r["hits"] for r in dealt.values()), 2
            ) if any(r["hits"] for r in dealt.values()) else 0.0,
            "fatal_rate_pct": round(
                100 * sum(r["fatals"] for r in dealt.values()) / sum(r["hits"] for r in dealt.values()), 2
            ) if any(r["hits"] for r in dealt.values()) else 0.0,
            "kills": sum(kills.values()),
        },
        "dealt": {actor: finish_dealt(actor, row) for actor, row in
                  sorted(dealt.items(), key=lambda kv: -kv[1]["damage"])},
        "taken": {actor: finish_taken(row) for actor, row in
                  sorted(taken.items(), key=lambda kv: -kv[1]["hp"])},
        "sustain": {
            actor: {
                "heal_self": {"amount": healed[actor]["self_amount"], "count": healed[actor]["self_count"]},
                "heal_other": {
                    "amount": healed[actor]["other_amount"],
                    "count": healed[actor]["other_count"],
                    "by_target": {t: dict(v) for t, v in healed[actor]["by_target"].items()},
                },
                "hps": round(
                    (healed[actor]["self_amount"] + healed[actor]["other_amount"]) / duration_s, 1
                ) if duration_s else None,
                "potions": dict(potions[actor]) if actor in potions else {},
            }
            for actor in sorted(set(healed) | set(potions))
        },
        "kills_by_foe": dict(kills.most_common()),
        "damage_by_foe": dict(damage_to_foe.most_common(20)),
        "open_questions": {
            "crit_applies_to_spells": {
                "answer": "yes" if spell_crits else ("no" if crit_by_element else "no data"),
                "crit_by_element": {
                    el: {
                        "hits": v["hits"],
                        "crits": v["crits"],
                        "rate_pct": round(100 * v["crits"] / v["hits"], 2) if v["hits"] else 0.0,
                    }
                    for el, v in sorted(crit_by_element.items(), key=lambda kv: -kv[1]["hits"])
                },
            },
            "glooth_earth_immunity": {
                "answer": (
                    "OVERRIDE (earth landed for nonzero damage)"
                    if any(h["amount"] > 0 for h in immunity_hits)
                    else ("REPLACE-consistent (earth hits all zero)" if immunity_hits else "no data — no earth hit on a glooth mob")
                ),
                "hits": immunity_hits[:20],
                "count": len(immunity_hits),
            },
        },
        "unknown_entry_kinds": dict(unknown_kinds),
    }


def to_markdown(rep: dict, title: str) -> str:
    L = [f"# Combat log report — {title}", ""]
    w, p = rep["window"], rep["party"]
    L += [
        f"**{w['entries']} combat entries** over **{w['duration_s']}s** · "
        f"party damage **{p['total_damage']:,}** ({p['dps']} dps) · "
        f"crit **{p['crit_rate_pct']}%** · fatal/Onslaught **{p['fatal_rate_pct']}%** · kills **{p['kills']}**",
        "",
        "## Damage by actor",
        "",
        "| Actor | Damage | Share | DPS | Hits | Crit % | Fatal % | Kills |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for actor, r in rep["dealt"].items():
        L.append(
            f"| {actor} | {r['damage']:,} | {r['share_pct']}% | {r['dps']} | {r['hits']} | "
            f"{r['crit_rate_pct']}% | {r['fatal_rate_pct']}% | {r['kills']} |"
        )

    L += ["", "## Damage by element per actor", ""]
    for actor, r in rep["dealt"].items():
        L += [f"### {actor}", "", "| Element | Damage | Share of actor | Hits | Crit % | Fatal % |",
              "|---|---:|---:|---:|---:|---:|"]
        for el, v in r["by_element"].items():
            L.append(
                f"| {el} | {v['damage']:,} | {v['share_of_actor_pct']}% | {v['hits']} | "
                f"{v['crit_rate_pct']}% | {v['fatal_rate_pct']}% |"
            )
        L.append("")

    L += ["## Damage taken by element", ""]
    for actor, r in rep["taken"].items():
        L += [
            f"### {actor} — {r['hp']:,} hp lost, {r['mana_absorbed']:,} mana absorbed over {r['hits']} hits "
            f"({r['incoming_crit_rate_pct']}% of them crits)",
            "", "| Element | HP | Share | Mana absorbed | Hits |", "|---|---:|---:|---:|---:|",
        ]
        for el, v in r["by_element"].items():
            L.append(f"| {el} | {v['hp']:,} | {v['share_of_hp_pct']}% | {v['mana_absorbed']:,} | {v['hits']} |")
        L += ["", f"Top attackers: " + ", ".join(f"{k} ({v:,})" for k, v in list(r["by_foe"].items())[:5]), ""]

    if rep["sustain"]:
        L += ["## Sustain — healing and potions", "",
              "| Actor | Healing done | HPS | Self-heals | Heals on others | HP potions | Mana potions |",
              "|---|---:|---:|---:|---:|---:|---:|"]
        for actor, s in rep["sustain"].items():
            p = s["potions"]
            total = s["heal_self"]["amount"] + s["heal_other"]["amount"]
            L.append(
                f"| {actor} | {total:,} | {s['hps']} | {s['heal_self']['amount']:,} ({s['heal_self']['count']}) | "
                f"{s['heal_other']['amount']:,} ({s['heal_other']['count']}) | "
                f"{p.get('hp_amount', 0):,} ({p.get('hp_count', 0)}) | "
                f"{p.get('mana_amount', 0):,} ({p.get('mana_count', 0)}) |"
            )
        for actor, s in rep["sustain"].items():
            for tgt, v in s["heal_other"]["by_target"].items():
                L.append(f"\n{actor} healed **{tgt}** for {v['amount']:,} over {v['count']} casts.")
        L.append("")

    q = rep["open_questions"]
    L += [
        "## Open questions",
        "",
        f"- **Do crits apply to spells?** → `{q['crit_applies_to_spells']['answer']}`",
    ]
    for el, v in q["crit_applies_to_spells"]["crit_by_element"].items():
        L.append(f"  - {el}: {v['crits']}/{v['hits']} crit ({v['rate_pct']}%)")
    L += [
        f"- **Glooth earth immunity** → `{q['glooth_earth_immunity']['answer']}` "
        f"({q['glooth_earth_immunity']['count']} earth hits on glooth mobs)",
        "",
        "## Socket message types seen",
        "",
        ", ".join(f"`{k}` ×{v}" for k, v in rep["message_types"].items()) or "_none_",
        "",
    ]
    if rep["unknown_entry_kinds"]:
        L += [f"⚠️ unrecognised combatlog `k` values: {rep['unknown_entry_kinds']}", ""]
    return "\n".join(L)


def diff(before: dict, after: dict) -> str:
    def delta(a, b, unit="", pct=True):
        if a in (None, 0) and b in (None, 0):
            return "—"
        if not a:
            return f"{b:,}{unit} (new)" if isinstance(b, int) else f"{b}{unit} (new)"
        d = b - a
        rel = f" ({100 * d / a:+.1f}%)" if pct and a else ""
        fmt = f"{a:,}{unit} → {b:,}{unit}" if isinstance(a, int) and isinstance(b, int) else f"{a}{unit} → {b}{unit}"
        return f"{fmt}{rel}"

    L = ["# Before / after", ""]
    bp, ap = before["party"], after["party"]
    L += [
        f"- window: {before['window']['duration_s']}s → {after['window']['duration_s']}s "
        f"({before['window']['entries']} → {after['window']['entries']} entries)",
        f"- **party dps**: {delta(bp['dps'], ap['dps'])}",
        f"- party damage: {delta(bp['total_damage'], ap['total_damage'])}",
        f"- crit rate: {delta(bp['crit_rate_pct'], ap['crit_rate_pct'], '%', pct=False)}",
        f"- fatal/Onslaught rate: {delta(bp['fatal_rate_pct'], ap['fatal_rate_pct'], '%', pct=False)}",
        f"- kills: {delta(bp['kills'], ap['kills'])}",
        "",
        "## Per actor",
        "",
        "| Actor | DPS before | DPS after | Δ | Share before | Share after |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for actor in sorted(set(before["dealt"]) | set(after["dealt"])):
        b = before["dealt"].get(actor, {})
        a = after["dealt"].get(actor, {})
        bd, ad = b.get("dps") or 0, a.get("dps") or 0
        pct = f"{100 * (ad - bd) / bd:+.1f}%" if bd else "new"
        L.append(
            f"| {actor} | {bd} | {ad} | {pct} | {b.get('share_pct', 0)}% | {a.get('share_pct', 0)}% |"
        )

    L += ["", "## Per element (dps)", "", "| Actor | Element | Before | After | Δ |", "|---|---|---:|---:|---:|"]
    bdur = before["window"]["duration_s"] or 1
    adur = after["window"]["duration_s"] or 1
    for actor in sorted(set(before["dealt"]) | set(after["dealt"])):
        b_el = before["dealt"].get(actor, {}).get("by_element", {})
        a_el = after["dealt"].get(actor, {}).get("by_element", {})
        for el in sorted(set(b_el) | set(a_el)):
            bd = round(b_el.get(el, {}).get("damage", 0) / bdur, 1)
            ad = round(a_el.get(el, {}).get("damage", 0) / adur, 1)
            pct = f"{100 * (ad - bd) / bd:+.1f}%" if bd else "new"
            L.append(f"| {actor} | {el} | {bd} | {ad} | {pct} |")

    L += [
        "",
        "> Both windows must be the same hunt, same party and comparable length for this to mean "
        "anything. DPS is per wall-clock second of the capture window, so idle time (walking, "
        "waiting on respawn) dilutes it — keep the windows similar in composition.",
        "",
    ]
    return "\n".join(L)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("capture", nargs="?", type=Path,
                    help="NDJSON capture from sink.py, or a directory of them. "
                         "Omit to use the newest capture in captures/.")
    ap.add_argument("-o", "--out", type=Path, help="write the report JSON here")
    ap.add_argument("--md", type=Path, help="write a markdown report here")
    ap.add_argument("--diff", nargs=2, type=Path, metavar=("BEFORE", "AFTER"),
                    help="two report JSON files produced by -o")
    args = ap.parse_args()

    if args.diff:
        before = json.loads(args.diff[0].read_text(encoding="utf-8"))
        after = json.loads(args.diff[1].read_text(encoding="utf-8"))
        out = diff(before, after)
        print(out)
        if args.md:
            args.md.write_text(out, encoding="utf-8")
            print(f"\nwrote {args.md}", file=sys.stderr)
        return 0

    capture = args.capture or (Path(__file__).parent / "captures")
    if capture.is_dir():
        candidates = sorted(capture.glob("*.ndjson"), key=lambda p: p.stat().st_mtime)
        if not candidates:
            ap.error(f"no .ndjson captures in {capture} — is sink.py running and the userscript live?")
        capture = candidates[-1]
        print(f"using newest capture: {capture}", file=sys.stderr)
    elif not capture.exists():
        ap.error(f"no such capture: {capture}")

    report = analyse(load_events(capture))
    md = to_markdown(report, capture.stem)

    if args.out:
        args.out.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"wrote {args.out}", file=sys.stderr)
    if args.md:
        args.md.write_text(md, encoding="utf-8")
        print(f"wrote {args.md}", file=sys.stderr)
    if not args.out and not args.md:
        print(md)
    else:
        print(md, file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
