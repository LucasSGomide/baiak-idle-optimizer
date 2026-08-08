# 02 — Split the paladin's damage into basic attacks and spells

**Roadmap:** [49](../../roadmap/49-attack-speed-on-a-standalone-boss.md) · **Scope:** back-end · **Depends on:** —

## Context
- `wiki/01-tiers-raridade.md:160` says attack speed scales the **basic hit only**, dead "when the
  basic hit is a rounding error next to your spells". The paladin fires ~118 attack spells per
  five-minute run on fixed 4 s and 8 s cooldowns, identical on both arms. That is the leading
  explanation for §4a's zero, and roadmap 38 could not test it because it could not separate the
  two halves of the paladin's damage.
- It can now. `combat_event.source_kind` (`basic | spell | weapon_element`) and `ability_id` landed
  with the missile-ability work, so a hit that flew is attributed. Both columns are nullable and
  must stay so: `combatlog` never names the source, melee has no projectile, and the 72 captures
  recorded before the frames were kept can never be back-filled.
- So the split has to report **unattributed** as its own bucket. Folding unattributed into `basic`
  would manufacture exactly the finding this item is testing for. Captures 68–71 predate the
  frames and will come back fully unattributed — that is the correct answer for them, and the
  regression test for this slice.
- `amountPerTick` restricted to `basic` hits is the number attack speed has to move. Pooled over
  everything it is diluted by a spell rotation that does not care about swing rate, which is what
  §4a was measuring without knowing it.
- Built before the runs so a failure to separate the halves surfaces on an existing capture rather
  than after eight boss pulls.

## Technical details
- **Analysis** — the observable is **damage per attack**, `make attack-reconcile`'s
  `amountPerTick`, not dps. §4a's whole finding is that dps hid the mechanism and damage per attack
  showed it, and *Measure the direct observable* records the same lesson three more times.
- **Analysis** — report `emptyTickShare` alongside it. On trash it was ~1% on both arms; if it
  climbs on the fast arm against a boss, the extra attacks are being wasted for a different reason
  and the answer is not simply "it pays here".
- **Analysis** — split the paladin's damage into basic-attack and spell halves, which is the
  measurement 38 could not make. A boss fight is single-target, so a hit belongs to the swing
  cadence or to a `cast_event` cooldown and the two periods are distinguishable; on trash they are not, and on the
  slow arm the swing period (1951 ms) sat so close to the effective cast period (~2000 ms) that a
  naive window could not separate them at all. Keep the cadence as a **cross-check** on
  `source_kind`, not as the primary split.
- **Back-end** — extend the `attack-reconciliation` DAO and its CLI summary rather than adding a
  parallel measurement. The DAO is read-only and keeps its per-wave grain; the CLI rolls up.
- **Back-end** — no custom errors; throw the built-in `@nestjs/common` exceptions
  (non-negotiable 5). No `console.*` (non-negotiable 6).

## Acceptance criteria
- [ ] `(integration)` reconciliation rows carry matched damage split by `source_kind`, with
      unattributed hits in their own bucket and never folded into `basic`
- [ ] `(integration)` a capture recorded before projectile frames existed comes back fully
      unattributed rather than with a zeroed split
- [ ] `(unit)` the summary's per-source amounts sum to the matched total for the group
- [ ] `(unit)` the summary reports `amountPerTick` restricted to `basic` hits alongside the pooled
      one, and null when the group has no ticks
- [ ] `(unit)` `emptyTickShare` is unchanged by the split — it is a property of ticks, not of hits
- [ ] `(integration)` the median inter-hit gap for `basic` hits is returned per group, so the swing
      cadence can be checked against `cast_event` periods

## References
- `packages/api/src/application/dao/attack-reconciliation.dao.ts` — the read model this extends.
- `packages/api/src/entry-point/cli/reconcile-attack-ticks.cli.ts` — `make attack-reconcile`, the
  measurement already used for §4a.
- `packages/api/src/config/database/schemas/capture.schema.ts:168` — `source_kind` and
  `ability_id`, and the comment on why both are nullable.
- `packages/api/src/config/database/schemas/capture.schema.ts:195` — `cast_event`, from `fx.cd`.
- `docs/knowledge-base/stat-weights.md` §4a and *Measure the direct observable*.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:160` — attack speed scales the basic hit only.
- `docs/roadmap/07-rotation-analysis.md` — the same split from the rotation side.
- `docs/gotchas.md` #3 — domain objects never import Drizzle schemas.

## Implement with
`/api-feature`
