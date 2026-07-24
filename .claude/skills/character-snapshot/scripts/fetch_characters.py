#!/usr/bin/env python3
"""
Fetch character data from the Baiak Idle tRPC API and render markdown snapshots.

The `characters.list` procedure returns everything the game knows about your characters:
talent tree allocation, equipment with rarity tiers / rolled attributes / imbuements,
skills, Helper config, spell rotation, prey and bestiary progress. This replaces
scraping the game UI entirely.

Usage:
  export BAIAK_TOKEN='<localStorage["baiak-idle-token"]>'
  ./fetch_characters.py                     # write characters/*.md (+ raw json)
  ./fetch_characters.py --stdout            # print report, write nothing
  ./fetch_characters.py --from-file r.json  # parse a saved response (no network)
  ./fetch_characters.py --name Finório      # only this character

The token is read from $BAIAK_TOKEN (or --token). It is never written to disk.
Read-only: this only issues the GET query, never a mutation.
"""

import argparse
import json
import os
import sys
import urllib.request
import urllib.error
from datetime import datetime, timezone
from pathlib import Path

API = "https://baiakidle.com/api/trpc/characters.list?batch=1&input=%7B%7D"
REPO = Path(__file__).resolve().parents[4]
NODES = Path(__file__).resolve().parents[2] / "tibia-idle-build" / "scripts" / "nodes.json"
OUTDIR = REPO / "characters"

# Rarity attribute table, extracted from the client bundle (`l4`). id -> (name, per-level, is_pct)
ATTRS = {
    1: ("Weapon Attack", 1.0, True),    2: ("Defense", 2.0, False),      3: ("Armor", 1.0, False),
    4: ("Onslaught", 0.5, True),        5: ("Crit Chance", 0.35, True),  6: ("Crit Damage", 1.5, True),
    7: ("Life Leech", 0.4, True),       8: ("Mana Leech", 0.4, True),    9: ("Loot", 1.0, True),
    10: ("Exp", 1.0, True),             11: ("Protect All", 0.17, True), 12: ("Protect Fire", 0.5, True),
    13: ("Protect Earth", 0.5, True),   14: ("Protect Energy", 0.5, True), 15: ("Protect Ice", 0.5, True),
    16: ("Protect Holy", 0.5, True),    17: ("Protect Death", 0.5, True), 18: ("Attack Speed", 0.5, True),
    19: ("Spell Damage", 0.5, True),    20: ("Spell Healing", 0.5, True), 21: ("Max HP", 0.5, True),
    22: ("Max Mana", 0.5, True),        23: ("HP Regen", 0.08, True),    24: ("MP Regen", 0.08, True),
    25: ("Execute", 0.25, True),        26: ("Frenzy", 0.25, True),      27: ("Fire Damage", 0.5, True),
    28: ("Earth Damage", 0.5, True),    29: ("Energy Damage", 0.5, True), 30: ("Ice Damage", 0.5, True),
    31: ("Holy Damage", 0.5, True),     32: ("Death Damage", 0.5, True),
}

TIER_NAMES = {0: "Common", 1: "Uncommon", 2: "Rare", 3: "Epic", 4: "Legendary", 5: "Mythical"}
IMBUE_TIERS = {1: "Basic", 2: "Intricate", 3: "Powerful"}
VOC_LETTER = {"paladin": "P", "druid": "D", "knight": "K", "sorcerer": "S", "monk": "M"}
# HP / mana per level, from wiki/04-vocacoes.md — used to detect gear contribution
VOC_GAINS = {"knight": (15, 5), "paladin": (10, 15), "sorcerer": (5, 30), "druid": (5, 30), "monk": (13, 8)}

SLOT_ORDER = ["weapon", "ammo", "shield", "helmet", "armor", "legs", "boots", "amulet", "ring"]


def fetch(token):
    req = urllib.request.Request(API, headers={
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        # A browser-ish UA avoids Cloudflare serving a challenge page instead of JSON
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")[:400]
        if e.code == 401:
            sys.exit("error: 401 UNAUTHORIZED — token missing or expired. Re-copy baiak-idle-token from Local Storage.")
        sys.exit(f"error: HTTP {e.code}\n{body}")
    except urllib.error.URLError as e:
        sys.exit(f"error: could not reach the API: {e.reason}")


def unwrap(payload):
    """tRPC batch envelope -> list of characters."""
    if isinstance(payload, dict):
        payload = [payload]
    if not isinstance(payload, list) or not payload:
        sys.exit("error: unexpected response shape (expected a tRPC batch array)")
    first = payload[0]
    if "error" in first:
        err = first["error"]
        msg = err.get("json", {}).get("message") or err.get("message") or json.dumps(err)[:200]
        sys.exit(f"error: tRPC returned an error: {msg}")
    try:
        return first["result"]["data"]
    except (KeyError, TypeError):
        sys.exit("error: could not find result.data in the response")


def tree_cost(voc, ranks):
    """Point cost of an allocation, and unspent points. Returns (spent, detail_rows)."""
    if not NODES.exists():
        return None, []
    data = json.loads(NODES.read_text())
    letter = VOC_LETTER.get(voc)
    if letter not in data:
        return None, []
    nodes = data[letter]["nodes"]
    total, rows = 0, []
    for nid, rank in ranks.items():
        n = nodes.get(nid)
        if not n:
            rows.append((nid + " (UNKNOWN NODE)", rank, 0, ""))
            continue
        cost = n["cost"] if n["kind"] == "notable" else n["cost"] * rank * (rank + 1) // 2
        total += cost
        eff = ", ".join(
            f"{k} +{round(v * (1 if n['kind'] == 'notable' else rank), 2)}"
            for k, v in n["per_rank"].items()
        )
        rows.append((n["name"] + (" *" if n["kind"] == "notable" else ""), rank, cost, eff))
    rows.sort(key=lambda r: -r[2])
    return total, rows


def fmt_attrs(attrs):
    out = []
    for a in attrs or []:
        name, per, pct = ATTRS.get(a["id"], (f"attr#{a['id']}", 0, True))
        lvl = a.get("level", 1)
        val = round(per * lvl, 4)
        out.append(f"{name} +{val}{'%' if pct else ''}" + (f" (lvl {lvl})" if lvl != 1 else ""))
    return out


def fmt_imbues(imbues):
    out = []
    for im in imbues or []:
        hrs = im.get("ms", 0) / 3_600_000
        out.append(f"{im['id'].title()} {IMBUE_TIERS.get(im.get('tier'), '?')} ({hrs:.1f}h left)")
    return out


def render(c):
    st = c.get("state", {})
    voc = c.get("vocation", "?")
    lvl = c.get("level", 0)
    name = c.get("name", "?")
    now = datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M")

    L = []
    A = L.append
    A(f"# {name} — {voc.title()} — Level {lvl}")
    A("")
    A(f"> Fetched from `characters.list` (tRPC API) on {now}. Generated by "
      "`.claude/skills/character-snapshot/scripts/fetch_characters.py` — **do not hand-edit; re-run instead.**")
    A(f"> Character id `{c.get('id')}` · saveVersion `{c.get('saveVersion')}` · promoted: "
      f"{'yes' if st.get('promoted') else 'NO — promote for 20k gold'}")
    A("")

    # ---- core stats
    hp_per, mp_per = VOC_GAINS.get(voc, (0, 0))
    hp_base, mp_base = 100 + hp_per * lvl, 50 + mp_per * lvl
    hp_max, mp_max = c.get("hpMax", 0), c.get("mpMax", 0)
    A("## Core stats")
    A("")
    A("| Stat | Value | Base by formula | Gear/tree bonus |")
    A("|---|---|---|---|")
    A(f"| Max HP | {hp_max:,} | {hp_base:,} | {'—' if hp_max == hp_base else f'+{hp_max - hp_base:,} ({(hp_max/hp_base-1)*100:.1f}%)'} |")
    A(f"| Max Mana | {mp_max:,} | {mp_base:,} | {'—' if mp_max == mp_base else f'+{mp_max - mp_base:,} ({(mp_max/mp_base-1)*100:.1f}%)'} |")
    A(f"| Experience | {c.get('experience', 0):,} | | |")
    A(f"| Gold (account) | {c.get('gold', 0):,} | | |")
    A(f"| Stamina | {st.get('stamina', 0)/60:.1f} min | | |")
    A("")

    # ---- skills
    sk = st.get("skills", {})
    if sk:
        A("## Skills")
        A("")
        A("| Skill | Level |")
        A("|---|---|")
        for k in ("magic", "distance", "shielding", "melee", "fist"):
            if k in sk:
                A(f"| {k.title()} | **{sk[k]}** |")
        A("")

    # ---- tree
    ranks = st.get("tree", {}) or {}
    spent, rows = tree_cost(voc, ranks)
    A("## Talent tree")
    A("")
    if spent is None:
        A(f"No node data for `{voc}` in nodes.json — raw ranks: `{json.dumps(ranks)}`")
    else:
        unspent = lvl - spent
        A(f"**{spent}/{lvl} points spent**" + (
            f" — ⚠️ **{unspent} UNSPENT**" if unspent > 0 else
            f" — ⚠️ over budget by {-unspent}" if unspent < 0 else " — fully allocated"))
        A("")
        A("| Node | Rank | Cost | Effect |")
        A("|---|---|---|---|")
        for nm, rk, cost, eff in rows:
            A(f"| {nm} | {rk} | {cost} | {eff} |")
        A("")
        A(f"Rebuild the import code with:  \n"
          f"`python3 .claude/skills/tibia-idle-build/scripts/buildcode.py encode "
          f"--voc {VOC_LETTER.get(voc,'?')} --level {lvl} --ranks '{json.dumps(ranks, ensure_ascii=False)}'`")
    A("")

    # ---- equipment
    eq = st.get("equipment", {}) or {}
    A("## Equipment")
    A("")
    A("| Slot | Item | Tier | Rolled attributes | Imbuements | Upgrade |")
    A("|---|---|---|---|---|---|")
    slots = [s for s in SLOT_ORDER if s in eq] + [s for s in eq if s not in SLOT_ORDER]
    for s in slots:
        it = eq[s] or {}
        tier = it.get("tier", 0)
        tname = f"{TIER_NAMES.get(tier, tier)} ({tier})"
        at = fmt_attrs(it.get("attrs")) or ["—"]
        im = fmt_imbues(it.get("imbues")) or ["—"]
        up = it.get("upLevel", 0)
        A(f"| **{s}** | {it.get('name','—')} | {tname} | {'<br>'.join(at)} | {'<br>'.join(im)} | "
          f"{'+' + str(up) if up else '—'} |")
    A("")
    empty = [s for s in SLOT_ORDER if s not in eq]
    if empty:
        A(f"**Empty slots:** {', '.join(empty)}")
        A("")
    noattr = [s for s in slots if not (eq[s] or {}).get("attrs")]
    if noattr:
        A(f"**Tier 0 / no rolled attributes:** {', '.join(noattr)} — these are free upgrade targets.")
        A("")

    # ---- rotation + helper
    rot = st.get("rotation") or []
    mm = st.get("spellMinMobs", {}) or {}
    A("## Rotation")
    A("")
    if rot:
        A("| Slot | Spell | min mobs |")
        A("|---|---|---|")
        for i, sp in enumerate(rot, 1):
            A(f"| {i} | `{sp or '(empty)'}` | {mm.get(sp, '—')} |")
    else:
        A("_No rotation set — the character will not cast._")
    A("")

    h = st.get("helper", {}) or {}
    if h:
        A("## Helper config")
        A("")
        A("| Setting | Value |")
        A("|---|---|")
        heal_spell = h.get("healSpell", "")
        A(f"| healEnabled | {h.get('healEnabled')} |")
        # An empty healSpell is the UI's "automatic" mode — the game picks the best heal
        # available at the time. It does NOT mean no heal is configured.
        A(f"| **healSpell** | {'`' + heal_spell + '`' if heal_spell else '_automatic_ (game picks the best heal)'} |")
        A(f"| healBelow | {h.get('healBelow')}% |")
        A(f"| hpPotion | {st.get('hpPotion') or '(none)'} |")
        A(f"| hpBelow | {st.get('hpBelow')}% |")
        A(f"| manaPotion | {st.get('manaPotion') or '(none)'} |")
        A(f"| manaBelow | {st.get('manaBelow')}% |")
        A(f"| magicShieldEnabled | {h.get('magicShieldEnabled')} ({h.get('magicShieldMode')}) |")
        A(f"| healFriend | {h.get('healFriend')} (below {h.get('healFriendBelow')}%) |")
        A(f"| targetMode | {h.get('targetMode')} · attackPos {h.get('attackPos')} |")
        A("")
        if not heal_spell:
            A("> `healSpell` empty = **automatic** mode in the UI (verified by the player) — the game "
              "picks the best available heal. Not a misconfiguration; the API just doesn't expose "
              "\"automatic\" as a distinct value.")
            A("")

    prey = st.get("prey") or []
    if prey:
        A("## Prey")
        A("")
        for p in prey:
            A(f"- bonus `{p.get('bonus')}` · rarity {p.get('bonusRarity')} · "
              f"active `{p.get('monsterKey') or '(none)'}` · {p.get('timeLeftMs',0)/60000:.0f} min left "
              f"· options: {', '.join(p.get('list') or [])}")
        A("")

    prog = st.get("progress", {}) or {}
    bst = {k[4:]: v for k, v in prog.items() if k.startswith("bst:")}
    if bst:
        top = sorted(bst.items(), key=lambda kv: -kv[1])[:10]
        A("## Bestiary — top 10 by kills")
        A("")
        A(", ".join(f"`{k}` {v:,}" for k, v in top))
        A("")

    return "\n".join(L) + "\n"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--token", default=os.environ.get("BAIAK_TOKEN"), help="defaults to $BAIAK_TOKEN")
    ap.add_argument("--from-file", help="parse a saved JSON response instead of calling the API")
    ap.add_argument("--name", help="only render this character")
    ap.add_argument("--stdout", action="store_true", help="print instead of writing files")
    ap.add_argument("--save-raw", action="store_true", help="also write the raw JSON next to the markdown")
    args = ap.parse_args()

    if args.from_file:
        payload = json.loads(Path(args.from_file).read_text())
    else:
        if not args.token:
            sys.exit("error: no token. Set BAIAK_TOKEN or pass --token.\n"
                     "  Get it from DevTools > Application > Local Storage > baiak-idle-token")
        payload = fetch(args.token)

    chars = unwrap(payload)
    if args.name:
        chars = [c for c in chars if c.get("name") == args.name]
        if not chars:
            sys.exit(f"error: no character named {args.name!r}")

    OUTDIR.mkdir(exist_ok=True)
    for c in chars:
        md = render(c)
        if args.stdout:
            print(md)
            continue
        voc = c.get("vocation", "x")
        slug = f"{c.get('name','char')}-{voc}".lower().replace(" ", "-")
        for a, b in [("ó", "o"), ("é", "e"), ("í", "i"), ("á", "a"), ("ã", "a"), ("ç", "c"), ("ú", "u")]:
            slug = slug.replace(a, b)
        path = OUTDIR / f"{slug}.md"
        path.write_text(md, encoding="utf-8")
        print(f"wrote {path.relative_to(REPO)}  (level {c.get('level')})")
        if args.save_raw:
            raw = OUTDIR / f"{slug}.raw.json"
            raw.write_text(json.dumps(c, ensure_ascii=False, indent=1), encoding="utf-8")
            print(f"wrote {raw.relative_to(REPO)}")


if __name__ == "__main__":
    main()
