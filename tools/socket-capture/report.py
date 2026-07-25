#!/usr/bin/env python3
"""Turn a captured socket session into build numbers.

Normally you don't call this directly — `make socket-capture` runs it on the capture it just took.

    # newest capture -> measurements/{date}-{hunt}[-{label}].{json,md}, named from the capture itself
    python3 tools/socket-capture/report.py --measurement --label post-respec

    # before/after the respec (either side may be a report .json or a raw .ndjson)
    python3 tools/socket-capture/report.py --diff before.json after.json --measurement

    # ad-hoc, anywhere
    python3 tools/socket-capture/report.py captures/2026-07-24T....ndjson -o out.json --md out.md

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
import datetime as dt
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

SPELL_ELEMENTS = ("holy", "fire", "ice", "earth", "energy", "death")
IMMUNITY_PROBE = ("glooth", "earth")  # foe substring, element — see wiki/10

REPO_ROOT = Path(__file__).resolve().parents[2]
MEASUREMENTS = REPO_ROOT / "measurements"
CAPTURES = Path(__file__).resolve().parent / "captures"
HUNT_CATALOG = REPO_ROOT / "data" / "hunts.json"
SLUG = re.compile(r"[^a-z0-9]+")
SEARCH_DIRS = (CAPTURES, MEASUREMENTS)


def resolve_input(path: Path, extensions: tuple[str, ...] = (".ndjson", ".json")) -> Path:
    """Find a capture or report given a bare name.

    Nobody wants to type `tools/socket-capture/captures/` — a name is looked up there and in
    measurements/, with the extension filled in when it's missing. `extensions` bounds what a
    suffix-less name may resolve to, so the capture argument can't land on a report JSON.
    """
    if path.exists():
        if path.suffix and path.suffix not in extensions:
            raise SystemExit(
                f"error: {path} is a {path.suffix} file, expected one of {', '.join(extensions)}"
            )
        return path
    candidates = []
    for directory in SEARCH_DIRS:
        if path.suffix:
            candidates.append(directory / path.name)
        else:
            candidates += [directory / f"{path.name}{ext}" for ext in extensions]
    for candidate in candidates:
        if candidate.exists():
            print(f"resolved {path} -> {candidate}", file=sys.stderr)
            return candidate
    raise SystemExit(
        f"error: no such capture or report: {path}\n"
        f"       looked in {CAPTURES} and {MEASUREMENTS} for "
        f"{path.name if path.suffix else path.name + '{' + ','.join(extensions) + '}'}"
    )


def slugify(text: str) -> str:
    return SLUG.sub("-", str(text).lower()).strip("-")


def hunt_names() -> dict[str, str]:
    """id -> display name, from the extracted client catalog. Empty if it isn't there."""
    try:
        catalog = json.loads(HUNT_CATALOG.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    return {h["id"]: h.get("name", h["id"]) for h in catalog.get("hunts", []) if h.get("id")}


def capture_meta(events: list[dict]) -> dict:
    """Which hunt, and which day — read off the capture so reports can name themselves.

    `joined` carries the hunt id outright; the wave `log` line carries the display name, which is
    the fallback when a capture starts mid-hunt and never sees a join.
    """
    hunt_id = hunt_name = None
    for ev in events:
        if ev.get("kind") != "msg":
            continue
        payload = ev.get("payload")
        if not isinstance(payload, dict):
            continue
        if ev.get("type") == "joined" and payload.get("huntId"):
            hunt_id = str(payload["huntId"])
            break
        if ev.get("type") == "log" and hunt_name is None:
            params = payload.get("params")
            if isinstance(params, dict) and params.get("hunt"):
                hunt_name = str(params["hunt"])

    names = hunt_names()
    if hunt_id:
        hunt_name = names.get(hunt_id, hunt_name or hunt_id)
    elif hunt_name:
        by_name = {v.lower(): k for k, v in names.items()}
        hunt_id = by_name.get(hunt_name.lower()) or slugify(hunt_name)
    else:
        hunt_id, hunt_name = "unknown-hunt", "unknown hunt"

    times = [ev["t"] for ev in events if ev.get("t")]
    date = dt.datetime.fromtimestamp(min(times) / 1000).date().isoformat() if times else \
        dt.date.today().isoformat()

    return {"hunt_id": hunt_id, "hunt_name": hunt_name, "date": date}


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
        "capture": capture_meta(events),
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
    c = rep.get("capture")
    if c:
        L += [f"**{c['hunt_name']}** (`{c['hunt_id']}`) · {c['date']}", ""]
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


def comparability_warnings(before: dict, after: dict) -> list[str]:
    """The footer caveat, checked instead of just stated."""
    out = []
    bc, ac = before.get("capture"), after.get("capture")
    if bc and ac and bc["hunt_id"] != ac["hunt_id"]:
        out.append(
            f"different hunts — `{bc['hunt_id']}` vs `{ac['hunt_id']}`. Damage taken by element is a "
            "property of the hunt, and mob HP/armour differ, so these numbers are not comparable."
        )
    bd = before["window"]["duration_s"] or 0
    ad = after["window"]["duration_s"] or 0
    if bd and ad and abs(ad - bd) / bd > 0.25:
        out.append(
            f"window lengths differ by more than 25% ({bd}s vs {ad}s). Rare procs (crit, fatal) in "
            "the shorter capture are noisy — see measurements/README.md."
        )
    return out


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
    bc, ac = before.get("capture"), after.get("capture")
    if bc and ac:
        L += [f"`{bc['hunt_id']}` {bc['date']} → `{ac['hunt_id']}` {ac['date']}", ""]
    for warning in comparability_warnings(before, after):
        L += [f"> ⚠️ {warning}", ""]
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


def load_report(path: Path) -> dict:
    """A report JSON, or a raw .ndjson capture analysed on the spot."""
    path = resolve_input(path)
    if path.suffix == ".ndjson":
        return analyse(load_events(path))
    return json.loads(path.read_text(encoding="utf-8"))


def measurement_stem(rep: dict, label: str | None, suffix: str = "") -> str:
    c = rep.get("capture") or {}
    parts = [c.get("date") or dt.date.today().isoformat(), c.get("hunt_id") or "unknown-hunt"]
    if suffix:
        parts.append(suffix)
    if label:
        parts.append(slugify(label))
    return "-".join(parts)


def claim(path: Path, force: bool) -> Path:
    """Refuse to clobber a measurement — same hunt, same day, no label is the collision."""
    if path.exists() and not force:
        raise SystemExit(
            f"error: {path} already exists. Pass label=<what-changed> to name this one, "
            f"or force=1 to overwrite."
        )
    return path


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("capture", nargs="?", type=Path,
                    help="NDJSON capture from sink.py, or a directory of them. "
                         "Omit to use the newest capture in captures/.")
    ap.add_argument("-o", "--out", type=Path, help="write the report JSON here")
    ap.add_argument("--md", type=Path, help="write a markdown report here")
    ap.add_argument("--diff", nargs=2, type=Path, metavar=("BEFORE", "AFTER"),
                    help="two reports to compare — report JSON from -o, or raw .ndjson captures")
    ap.add_argument("--measurement", action="store_true",
                    help="write into measurements/ named {date}-{hunt}[-{label}], "
                         "taking the date and hunt from the capture itself")
    ap.add_argument("--label", help="what was different about this run, e.g. post-respec")
    ap.add_argument("--force", action="store_true", help="overwrite an existing measurement")
    args = ap.parse_args()

    if args.diff:
        before = load_report(args.diff[0])
        after = load_report(args.diff[1])
        out = diff(before, after)
        print(out)
        for warning in comparability_warnings(before, after):
            print(f"warning: {warning}", file=sys.stderr)
        target = args.md
        if args.measurement:
            MEASUREMENTS.mkdir(parents=True, exist_ok=True)
            target = claim(MEASUREMENTS / f"{measurement_stem(after, args.label, 'compare')}.md",
                           args.force)
        if target:
            target.write_text(out, encoding="utf-8")
            print(f"\nwrote {target}", file=sys.stderr)
        return 0

    capture = args.capture or CAPTURES
    if capture.is_dir():
        candidates = sorted(capture.glob("*.ndjson"), key=lambda p: p.stat().st_mtime)
        if not candidates:
            ap.error(f"no .ndjson captures in {capture} — is sink.py running and the userscript live?")
        capture = candidates[-1]
        print(f"using newest capture: {capture}", file=sys.stderr)
    else:
        capture = resolve_input(capture, extensions=(".ndjson",))

    report = analyse(load_events(capture))
    out_json, out_md = args.out, args.md
    if args.measurement:
        MEASUREMENTS.mkdir(parents=True, exist_ok=True)
        stem = measurement_stem(report, args.label)
        out_json = claim(MEASUREMENTS / f"{stem}.json", args.force)
        out_md = claim(MEASUREMENTS / f"{stem}.md", args.force)

    md = to_markdown(report, (out_md or capture).stem)

    if out_json:
        out_json.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"wrote {out_json}", file=sys.stderr)
    if out_md:
        out_md.write_text(md, encoding="utf-8")
        print(f"wrote {out_md}", file=sys.stderr)
    if not out_json and not out_md:
        print(md)
    else:
        print(md, file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
