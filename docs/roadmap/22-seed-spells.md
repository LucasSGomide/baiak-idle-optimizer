# 22 — Seed spells

**Depends on:** — · **Status:** not-started · **Estimate:** 5

## Context
- Doc 02 shipped eleven reference tables and left two blockers open. This is the first: **spells are
  not extracted.** `wiki/07-magias.md` is prose, and nothing in the database knows a spell exists.
- Every capture already records casts. `fx.cd` carries `{slot, words, cd, group, gcd}` for each one,
  and `characters.list` returns the configured rotation with `minMobs` per slot. Both are joined by
  the spell's **words** — the literal wire string, `exori dir san`. Without a `spell` table those
  strings are unresolvable text.
- This blocks doc 07 (rotation analysis) outright, and the spell-rotation section of the AI build
  suggester behind it. It is split out of doc 02 rather than folded into a consumer so that both get
  unblocked by one piece of work.
- Reference data is upsert-only and provenance-stamped, exactly like the eleven tables already
  seeded — this item adds a twelfth, it does not invent a pattern.

## Technical Details:
- **Database** — `spell(words, name, vocations, level, mana, group, gcd_ms, cooldown_ms, element,
  kind)` keyed on the exact `words` string, which is the natural key and the join target for
  `cast_event`.
- **Database** — `first_seen_snapshot_id` / `last_seen_snapshot_id` like every other reference table,
  so a spell removed by a game deploy is detectable without versioning the table.
- **Back-end** — extraction follows whichever path doc 02's seeders already use: re-run bundle
  extraction, or read committed `data/*.json`. Both must produce the same seeder input.
- **Back-end** — `words` must match the wire string byte-for-byte. A trimmed, title-cased or
  accent-stripped value silently fails to join and looks like "the character never cast anything".
- **Seeders** — `reference/spells.seeder.ts`, idempotent, wired into `db:seed:reference` alongside
  the existing five.
- **Dependencies** — none.
- **Front-end** — none.

### Technical References:
- `wiki/07-magias.md` — the prose source, still the only record.
- `fx.cd` shape: `{slot, words, cd, group, gcd}`; `slot` is the party-member index, identical to
  `fx.atk.memberId`.
- `group: "attack"` with `gcd: 2000` — the attack-group cooldown Sorcerer `Momentum` procs against.
- Observed rotation, capture 1: paladin `exori dir san` 1,004 · `exevo mas san` 864 · `exori con`
  695 · `exori gran con` 387 · `utori san` 206; druid `adori mas flam` 955 · `exura sio` 824 ·
  `exori flam` 517 · `exori gran tera` 493 · `exevo gran mas tera` 459 · `exevo gran mas frigo` 396.
  These are the strings the seeded rows have to match.
- Verified join: `exura sio` (slot 1) = 576 casts exactly matched `combatlog.healOther`;
  `exura gran san` (slot 0) = 18 matched `healSelf`. The join works when the words match.
- Rune casts (`adori mas flam`) consume charges and gold — if the bundle carries per-cast cost, seed
  it; doc 07 wants it.
- `packages/api/src/config/database/seeders/reference/` — the five existing seeders and the shape to
  follow.
- `scripts/extract_catalog.py` — locates tables by code shape, never by variable name or offset.
- `docs/gotchas.md` #2 — every exposed enum has an explicit `enumName`; `group` and `element` are
  candidates.

## Open questions:
- **Grill this with `/roadmap-plan-item` before `/roadmap-task-breakdown`.** It was split out of doc
  02's blocker list from a working session, not stress-tested on its own.
- Whether the bundle actually carries spells in an extractable table is **unconfirmed** — doc 02 said
  only that they are "not extracted yet", not that extraction is possible. If it is not, the fallback
  is hand-transcribing `wiki/07-magias.md`, which changes the shape and the estimate.
- Doc 02's open decision applies here: whether extraction stays in Python or is ported to TypeScript.

## Blockers:
- Extraction feasibility is unverified (see Open questions). Confirm the bundle exposes spells before
  breaking this down.
