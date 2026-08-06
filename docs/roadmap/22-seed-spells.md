# 22 — Seed spells

**Depends on:** — · **Status:** done · **Estimate:** 5

## Context
- Doc 02 shipped eleven reference tables and left two blockers open. This is the first: **spells are
  not extracted.** `docs/knowledge-base/wiki/07-magias.md` is prose, and nothing in the database knows a spell exists.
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
- `docs/knowledge-base/wiki/07-magias.md` — the prose source, still the only record.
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

## Resolved at breakdown (2026-08-03):
- **The bundle carries spells, confirmed against the live client.** `/jogar/assets/index-*.js` holds
  one contiguous array of **107 spells** — 107 `{words:"…",name:"…"` literals in a ~20 KB span, largest
  inter-row gap 252 bytes. Verified at `index-CiEO_ICq.js`; the hash changes every deploy, so the
  locator goes by code shape like every other one in `extract_catalog.py`. This closes the
  extraction-feasibility blocker.
- **The wiki fallback is off the table.** `docs/knowledge-base/wiki/07-magias.md` lists ~25 "highlights" out of 107 and
  carries no mana and no cooldown, so transcription could never have produced the table. Good thing
  extraction works.
- **Extraction stays in Python**, in the existing `scripts/extract_catalog.py`. Doc 02's open
  Python-vs-TypeScript decision is settled for this item by following the path already there.
- **Row shape:** `{words, name, imageId, vocs[], level, mana, cd, type, effect}` plus `range`,
  `missile`, `radius`, `targeted`, `chain`, `promo`, `goldCost` where they apply.
- **`goldCost` is present on 21 rows** — the runes. Doc 07's per-cast gold cost is extractable, and
  `spell.schema.ts` gains the column it currently lacks.
- **There is no `group` and no `gcd` on a spell row**, so `group_name` and `group_cooldown_ms` are
  **derived** from `type` against the global 2s / 1s / 2s cooldowns. `cast_event.group_name` is
  captured ground truth, so the derivation is checked against real rows rather than asserted.
- **`element` is derived too**, by fragment match on the words in `docs/knowledge-base/wiki/07`'s fixed order — including
  the `exori con` / `exori gran con` = **physical** case.
- **`spell.group_name` is `text` while `cast_event.group_name` is the `SpellGroup` enum.** They join,
  so the migration aligns them on the enum (gotcha #2).
- **`dmg` and `heal` are arrow functions inline in the bundle** — the real damage and healing
  formulas. Not JSON-serializable and out of scope here, but they exist and are readable as source
  text: **docs 43 and 44 should not fit curves blind without looking at them first.**
- The pre-breakdown note to grill this with `/roadmap-plan-item` is discharged: the three open
  questions it was written for are answered above.

## As built

- **The breakdown's `goldCost` count was wrong.** It said 21 runes; the bundle prices **16**
  (`adori*` / `adura*`). Nothing downstream cared, but the acceptance criterion asserted the number.
- **There is no support-typed spell.** `type` only ever takes `heal` / `strike` / `area`, and
  `utamo vita` does not exist in this game, so the `support` group is reachable in code and never in
  data. The branch is unit-tested and will never see a real row until the game adds one.
- **`element` needed its own enum.** The derivation returns `healing` for `exura*`, which is not a
  damage element: adding it to `ELEMENT_VALUES` would have given every monster a healing resistance
  row and every item a healing absorb, because `monster.mapper.ts` iterates that list. `SpellElement`
  is composed as `[...ELEMENT_VALUES, 'healing']` — extended, never re-listed.
- **The client's own element chain is the ground truth, and it is not the wiki's order.** It reads
  `flam`, `frigo`, `\bvis\b`, `tera`, `mort`, `san`, `exura`. Both orders were checked against all
  107 spells and agree on every one, but only the client's carries the `vis` word boundary.
- **`game_key` was dropped.** `words` is the natural key and the two would have held the identical
  string, so the upsert targets `spell_words_key` rather than the `spell_game_key_key` the breakdown
  assumed.
- **`drizzle-kit generate` prompts interactively** when one table both gains and loses a column, and
  fails outright without a TTY. Splitting into two migrations is the way through.
