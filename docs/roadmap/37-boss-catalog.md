# 37 — Boss catalog

**Depends on:** 02, 16 · **Status:** done · **Estimate:** 4

## Context
- "Which boss can I fight, and what does it drop" has no answer in the app. `data/bosses.json` holds
  96 standalone bosses and is the only reference file never seeded — 02 loaded monsters, hunts,
  items and talents, and skipped this one.
- These are **not** the stage bosses. All 42 stage boss keys are also ordinary spawns of their own
  hunt, so a stage boss is the same monster scaled up. None of the 96 appears as an ordinary spawn;
  each ships its own `monsters.json` entry with its own HP, resists and loot. Stage bosses belong to
  11, the hunt selector.
- That distinction is what unblocks this from 12. 12's unexplained multiplier and its unverified
  boss resistances are both properties of a *derived* boss. Nothing here is derived, and 12 is
  blocked on a standalone boss run that has never been captured — this ships first and gives you the
  screen to pick which boss to go capture.
- Read-only reference browsing. No capture, no planner, no party stats.

## Technical Details:
- **Database** — `boss(id, game_key unique, monster_id → monster, min_level, rarity, summon_count,
  first_seen_snapshot_id, last_seen_snapshot_id, updated_at)`, mirroring `hunt`, plus
  `boss_summon(boss_id, monster_id → monster, position)` — all 4 summon refs resolve, so
  `monster_id` is a real FK, not a text key.
- **Database** — `boss_rarity` enum (`bane | archfoe | nemesis`) with an explicit `enumName` shared
  across schema, DTO and generated client (non-negotiable 3, gotcha #2).
- **Seeders** — `bosses.seeder.ts` alongside `hunts.seeder.ts`, upserting by `game_key` and
  resolving `boss_key` → `monster.id` the way `hunts.seeder.ts:41` resolves its stage boss.
- **Back-end** — one read-only DAO returning all 96 with resists, abilities and loot in a single
  query. No write side, no repository (non-negotiable 7).
- **Back-end** — effective HP is `base_hp × BOSS_HP_FACTOR` (4.5), computed in the API from one
  named constant so 12 corrects it in a single place. Exp ships as-is; `boss.exp` is 100% in
  `adminConfig.monsterMult`.
- **Back-end** — `deals` elements come from the monster's `abilities` blob with `healing` dropped;
  it is not a damage element, and `target-reference.dao.ts:23` already documents the same exclusion.
- **Front-end** — two-column card grid, sorted `min_level asc, name asc`. Card shows effective HP,
  exp, damage range, rarity badge, the full seven-element resist row, dealt elements, and summons
  only on the 3 bosses that declare any.
- **Front-end** — resistance is a **sort**, not a filter: pick an element and the list reorders by
  `monster_resist.value` against it, least resistant first, with a direction toggle and
  `min_level asc` as tiebreak. A boolean `weak to` filter would match 35 of 96 and read as broken —
  ordering keeps every boss visible and still answers "who is softest to ice". The sorted element is
  highlighted in the card's resist row.
- **Front-end** — rarest 3–4 drops per card ordered `chance asc, item_key asc` (ties are frequent —
  Dragon Pack has four items at 600), with a show-all expand for the full table.
- **Front-end** — the endpoint returns all 96 and the screen filters in memory: substring match on
  boss name and loot `item_key`; a `deals` element filter, which stays categorical because a boss
  either has a death ability or it does not; and a `level ≤ N` cap, independent of sort, because a
  resist sort otherwise floats a level-340 boss above everything reachable. The cap does not read
  the party's level, so this screen keeps no dependency on 03. Filtering and sorting are not
  rule-shaped calculation, so non-negotiable 9 is not in play.

### Technical References:
- `data/bosses.json` — 96 entries, `{id, name, minLevel, bossKey, summons, summonCount, rarity,
  rarityDerived}`. `bossKey` is unique; `id` differs from it on 2, so `boss_key` is the natural key.
- Overlap between the 96 and the 42 stage bosses is **zero**; 138 distinct bosses exist in total.
- Stage-boss base HP tops out at 21,000. The 96 run 3,200 → 850,000, median ~290,000 — already
  boss-scale in the source.
- **Oberon: `monsters.json` says 60,000 HP, the in-game bosstiary shows 270,000 — exactly 4.5×.**
- 4.5 = `monster 200% × boss 150% × 1.5`. The same shape gives stage bosses
  `monster 200% × stageBoss 300% × 1.5` = 9.0, against 12's measured ~9.45 on a base of 2,600 —
  and 12 records 10–13% overkill inflation in that measurement. First hypothesis to fit both.
- `min_level` runs 5 → 340. Rarity splits 78 archfoe, 14 nemesis, 4 bane; `rarityDerived` is true on
  6, so 90 state it outright.
- Loot: mean 26 entries per boss, max 65, 2,498 rows across the 96. Whole payload is ~200KB.
- `monster_loot.item_key` is the raw display name (`"falcon shield"`, `monster.mapper.ts:66`), so
  loot search is an `ILIKE` on that column with no `item` join.
- Rarest-by-chance surfaces the right things: the falcon set on Oberon, `arcane dragon robe` on
  Dragon Pack, `spiritual horseshoe` on Bakragore.
- **61 of 96 declare no negative resist** — the reason resistance is a sort rather than a filter. 1
  boss declares no abilities at all; its `deals` row is absent, not an empty label.
- Weakness spread: fire 17, energy 13, ice 8, holy 6, earth 5, physical 3, death 2. Dealt elements:
  death 113, physical 77, fire 60, energy 44, earth 35, ice 21, holy 10 (`healing` 58, excluded).
- The 96 boss monsters are already in `monster`, `monster_resist` and `monster_loot` — 02 seeded all
  276 `monsters.json` entries. Only `min_level`, `rarity` and `summons` are missing.
- Nav entry required: `a65afe7` added a test asserting every screen is reachable from the nav.

## As built
- **`bosses.json` had to join the snapshot hash.** `sourcesSha256` lists its payloads explicitly, so
  a newly-seeded source is invisible to it until added — a bosses-only change would have reused the
  existing snapshot and made `first_seen`/`last_seen` lie about when a boss appeared.
- **The seeder resolves every monster key before its first write, unlike `hunts.seeder.ts`.** Hunts
  resolve inside the insert loop, which is fine there because its integration test asserts on the
  *child* table. Asserting "aborts rather than inserting a partial row" against the parent table
  fails that shape: 95 rows land before the 96th raises. Resolving up front is what makes the
  criterion true at the seeder level rather than only inside the CLI's transaction.
- **The boss table carries no `name`.** All 96 source names match `monster.name` exactly, so the
  column would have been a second copy that could drift.
- **Loot ordering is asserted by example, not by re-sorting in the test.** Postgres orders
  `item_key` by its own collation, and reproducing that in JS with `localeCompare` is a guess —
  Dragon Pack's seven-way tie at 600 pins the real order instead.
- **`exactOptionalPropertyTypes` shapes the front-end query object.** Clearing the element sort has
  to *set* the key to undefined, not delete it, so `BossQuery`'s optional fields are written
  `?: T | undefined` rather than plain `?: T`.

## Blockers:
- **`BOSS_HP_FACTOR` rests on one data point** — Oberon, 60,000 → 270,000. It matches the game and
  is far better than showing the raw 60,000, but a second bosstiary reading should confirm it before
  any planner in 12 treats the number as exact. The constant is the single place to correct.
- Whether the factor is one composed multiplier or two independent ones is unresolved, so
  `monster_variant` (12) stays the eventual home for it — this ships a constant, not a model.
