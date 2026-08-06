# 40 — Build model, stat registry and the evaluate endpoint

**Depends on:** 03, 23 · **Status:** not-started · **Estimate:** 8

## Context
- The back-end half of a Path-of-Building-style editor. Doc 03 flattens a *measured* snapshot into
  `snapshot_stat`; nothing flattens a *hypothetical* build, even though `stat-vector.vo.ts:26` says
  the accumulator exists to serve "a measured character snapshot and a hypothetical talent
  allocation alike". Gear is the missing half of that sentence.
- A build must survive a refresh. Doc 33 decided the `BT1-` code is the save format, but that was
  scoped to talents; ten equipment slots with tier, upgrade level, rolled attributes and imbuements
  do not fit a code and reference catalog ids that move between ingests. That decision is overturned
  here, for gear only.
- Totals cannot be sums. `docs/knowledge-base/wiki/01-tiers-raridade.md:69` proves Protect All and per-element absorb
  compose **multiplicatively and associatively**, while `snapshot_stat` stores one additive row per
  `(stat_key, source)`. Nothing in the repo records which rule applies to which key.
- Shipped before any UI so doc 41 is assembly, and so docs 08 and 09 have one evaluation path to
  search over rather than inventing a second.

## Technical Details:
- **Database** — `saved_build(id, character_id nullable, name, vocation, level, created_at,
  updated_at)`; `character_id` is null for a build made from scratch, so a build is not required to
  belong to a character that exists.
- **Database** — `saved_build_talent(build_id, node_id, rank)` and
  `saved_build_equipment(build_id, slot, item_id, tier, up_level)` with
  `saved_build_equipment_attr(…, rarity_attribute_id, level)` and
  `saved_build_imbuement(…, imbuement_id, tier)` — deliberately mirroring `snapshot_*` column for
  column, so seeding a build from a snapshot is a copy and never a translation.
- **Database** — `snapshot_equipment.up_level integer not null default 0`. It is missing today, and
  `docs/knowledge-base/wiki/01-tiers-raridade.md:118` makes upgrade level a base-stat multiplier, so every base stat the
  editor shows is wrong without it. Backfill is `0`; ingest reads the pouch/equipment `upLevel`.
- **Database** — `stat_key(key, group, unit, combination, label)` seeded as reference data.
  `combination` is `additive | multiplicative`, and it is what stops resistances being summed.
  `group` drives panel sectioning (offence, defence, sustain, utility) without web hard-coding it.
- **Back-end** — `POST /builds/evaluate`, stateless: takes a whole build (talents + equipment +
  rolls + imbuements + level + vocation) and an optional baseline `snapshotId`, returns the **dense**
  stat vector with per-source breakdown, the combined totals per the registry, and the delta against
  the baseline. Stateless is what makes it serve saved and unsaved builds identically.
- **Back-end** — one flattening path. The snapshot ingest of doc 03 and this endpoint must call the
  same domain code; two implementations that drift is the failure mode this item exists to prevent.
- **Back-end** — rolled attributes are `value = per_level × level`, strictly linear
  (`docs/knowledge-base/wiki/01-tiers-raridade.md:93`), and the count of attributes is capped by tier
  (`docs/knowledge-base/wiki/01-tiers-raridade.md:21`). Both are validated server-side; an over-tier roll is rejected,
  not clamped, matching `build-code.vo.ts:103`.
- **Back-end** — CRUD for `saved_build`: create (blank, from a snapshot, or from a `BT1-` code),
  list, read, update, delete. `ImportBuildCodeUseCase` already decodes the talent half.
- **Front-end** — none. This item ends at the endpoint.
- **Seeders** — `reference/stat-keys.seeder.ts`, idempotent, wired into `db:seed:reference`.

### Technical References:
- `packages/api/src/domain/value-object/stat-vector.vo.ts:26` — the accumulator, and its `declare`
  at :50 which is what makes a dense vector possible so a delta is defined on every key.
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts` — the existing flattening of
  equipment, rolled attributes and imbuements into a vector; the code this endpoint must share.
- `packages/api/src/config/database/schemas/character.schema.ts` — `snapshot_equipment`,
  `snapshot_equipment_attr`, `snapshot_imbuement`, `snapshot_stat`; the shapes to mirror.
- `packages/api/src/config/database/schemas/item.schema.ts` — `item_attr` already flattens every
  `absorb.*`, `skills.*` and `bonus.*` path across 9,760 items. No new item ingest is needed.
- `rarity_attribute` carries `per_level` and `is_pct` for all 32 attributes, keyed on the game's own
  numeric id.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:12` — the tier table: attribute slots and max attribute level per tier.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:69` — multiplicative, associative composition of Protect All and
  per-element absorb.
- `docs/roadmap/08-gear-planner.md` — "additive scoring will overstate stacked resistances", the same
  finding from the optimizer's side.
- `packages/api/src/application/read/evaluate-talent-allocation.use-case.ts` — the talent-only
  precedent for evaluating a hypothetical.

## Blockers:
- **Imbuement effect values do not exist.** `imbuement.effect_key` and `imbuement.value` are
  nullable and unseeded (doc 23), so today's `snapshot_stat` silently omits every imbuement
  contribution — a leech or crit total computed now is understated, not merely incomplete. Doc 23 is
  a hard dependency for this reason, not a nice-to-have.
- **The stat-key vocabulary has no single source.** Keys arrive from four places that were never
  reconciled: 40 effect keys in `.claude/skills/tibia-idle-build/scripts/nodes.json`, 32
  `rarity_attribute` rows, `item_attr`'s dotted paths, and doc 23's imbuement effects. Building the
  registry starts with proving these agree; where they disagree, one of them is wrong.
- **Which keys are multiplicative is only proven for protections.** `docs/knowledge-base/wiki/01-tiers-raridade.md:69`
  covers absorb and Protect All. For crit damage, attack speed and leech the composition rule is
  assumed additive with no evidence; those entries must be marked and surfaced as unverified, in the
  manner doc 06 established for `expectedFightDurationMs`.
- **`up_level` is not captured anywhere.** `explorations/README.md` records `upLevel` on the pouch
  grid DOM, but the equipment ingest path of doc 03 does not read it, so the column backfills to `0`
  and stays `0` until that ingest is extended.
