# 11 — Hunt selector

**Depends on:** 02, 03, 06 · **Status:** not-started · **Estimate:** 7

## Context
- 60 hunts, gated by level, each with a different monster mix and resistance profile. "Which hunt
  should I farm right now" is currently answered by `rank_hunts.py` against a hand-entered damage
  split. This feature runs the same ranking against the party's *measured* stat vectors and real
  capture history, and lets the objective vary — experience, gold, or a specific drop.

## Technical Details:
- **Back-end** — port `rank_hunts.py` onto the database with a parity test against its current
  output.
- **Back-end** — scoring per hunt: expected damage against the monster mix given the party's stat
  vectors, kills per hour capped by `maxAlive` and `spawnMs`, exp and gold per hour, and damage
  taken versus sustain.
- **Back-end** — objective switch from doc 06: `xp_per_hour | gold_per_hour | specific_drop`.
- **Back-end** — loot-driven search: "hunts whose loot contains a shield with 3 imbuement slots,
  reachable at level 163" is one query once `monster_loot` joins `item`.
- **Back-end** — calibration: where a capture exists for a hunt, prefer the measured kills-per-hour
  and effective HP over the computed estimate, and show both.
- **Database** — `hunt_stat(hunt_id, snapshot_id, expected_dps, kills_per_hour, xp_per_hour,
  gold_per_hour, computed_at)` as a cache, keyed so it invalidates on a new snapshot.
- **Front-end** — hunt explorer: filter by level, element weakness and loot; ranked by the party's
  measured profile, with a measured-vs-estimated badge.
- **Dependencies** — none beyond docs 02, 03, 06.
- **Seeders** — none.

### Technical References:
- `scripts/rank_hunts.py` — the existing model, and the only piece of the repo that is already a
  model rather than a record.
- `docs/knowledge-base/wiki/10-hunts-e-monstros.md` — the catalog and the ranking method.
- Hunt fields: `id, name, minLevel, monsters[], maxAlive, spawnMs`, plus `bossKey` on 42 of 60 and
  `weights` on one.
- `maxAlive` 4 and `spawnMs` 2200 are typical and set the hard ceiling on kills per hour.
- The limiting level for party gating is the lowest member's; no hunt unlocks between 154 and 163,
  so the reachable set is unchanged across that range.
- Party damage coverage is `physical · holy · ice · earth` (+fire via runes); **energy and death are
  blind spots**, reachable only through attack runes or an elemental damage imbuement — which makes
  hunt choice and imbuement choice (doc 09) interact.
- Loot chances are out of 100,000 (e.g. `gold coin 65300`, `silver amulet 80`).
- Effective HP must use the server multiplier (`monster 200%`), not the base value.
- 23 hunts were reachable at level 163 at the last review.

## Blockers:
- The damage formula (shared blocker with docs 08 and 10) — until it is fitted, expected DPS per
  hunt is a relative ranking, not an absolute number.
- Boss contribution to a hunt's yield cannot be modelled until doc 12 resolves boss scaling.
