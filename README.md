# Baiak Idle — build optimization workspace

Working notes, game-mechanic reference, and tooling for optimizing an **Elder Druid + Royal Paladin** duo
in [Baiak Idle](https://baiakidle.com).

## Layout

| Path | What's in it |
|---|---|
| `builds/` | Build files — allocation, import code, rarity-attribute tier list, imbuement priorities |
| `characters/` | **Generated** live character state (tree, gear, skills, Helper config). Do not hand-edit |
| `wiki/` | Scraped game mechanics + reverse-engineered internals. Numbered, source-linked |
| `api/` | Postman collection for the tRPC API |
| `roadmap.md` | Planned tooling, ordered by value-per-effort |
| `.claude/skills/` | Skills: build creation, wiki scraping, character snapshots |

## Common tasks

```bash
# refresh character data from the API (token from DevTools > Local Storage > baiak-idle-token)
export BAIAK_TOKEN='...'
python3 .claude/skills/character-snapshot/scripts/fetch_characters.py

# validate a talent allocation and generate its import code
python3 .claude/skills/tibia-idle-build/scripts/buildcode.py encode --voc P --level 173 --ranks '{...}'
python3 .claude/skills/tibia-idle-build/scripts/buildcode.py decode BT1-P173-...
python3 .claude/skills/tibia-idle-build/scripts/buildcode.py selftest   # verify the encoder
```

`BAIAK_TOKEN` is a session credential — keep it in the environment, never in a file here.

## Ground rules learned the hard way

1. **The official wiki has confirmed errors.** In-game testing and API data override it. When correcting,
   keep the original wording quoted or struck through and date the correction — see
   `wiki/04`, `wiki/05`, `wiki/06`, `wiki/08`.
2. **Verify mechanics before rating anything.** Every bad build here came from an unverified assumption,
   not bad math — "the Paladin has no spells" (false), "Weapon Attack is S-tier" (bows have atk 0),
   "prereqs are all-of" (they're any-of).
3. **Tier ratings must carry their conditions.** "S-tier" is meaningless without the crit chance,
   element, or loadout it assumes.
4. **Never hand-write an import code or a stat total.** `buildcode.py` does both and self-tests against
   a real exported code.
5. **Read-only against the game.** No mutations via the API, no changing settings while inspecting,
   never touch the auth token.

## Current state (2026-07-24)

- **Finório** — Royal Paladin 173. Still on the `rp-165` glass-cannon tree with **8 unspent points**.
  Proposed replacement: `builds/rp-173-divine-hybrid-spear-shield.md`.
- **Finéco** — Elder Druid 154. On the `ed-147` tree with **7 unspent points**. The `springsprout rod` has
  **no imbuement slots at all**, so `Epiphany` is blocked until a rod with slots is farmed.
- Measured party damage: **RP ~788/s vs ED ~1,371/s** — the Paladin is ~36% of output. That's the
  baseline any respec has to beat, and the reason this workspace exists.

## Party damage profile

Used to pick hunts and elemental imbuements — see `roadmap.md` item 4.

| Character | Deals |
|---|---|
| Elder Druid | **ice**, **earth** (ice-vs-earth lock still unresolved) |
| Royal Paladin (Divine Hybrid) | **physical**, **holy** |

Coverage: **physical · holy · ice · earth**. Blind spots: **fire, energy, death** — only reachable via
attack runes or an elemental damage imbuement. Prefer hunts whose monsters are weak to the four
covered elements; that is what makes farming targeted rather than opportunistic.
