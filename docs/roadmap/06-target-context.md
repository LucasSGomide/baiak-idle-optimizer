# 06 — Target context contract

**Depends on:** 02 · **Status:** done · **Estimate:** 7

## Context
- Every planner answers the same question against a different target: a normal hunt, a stage boss, a
  boss run, or a PVP opponent. Without one shared description of "what am I fighting", each planner
  grows its own and the UI cannot compose them. This feature defines that shape once, so a screen
  like "Boss Run Planner" is just the rotation, gear and imbuement planners invoked with the same
  context object.

## Technical Details:
- **Back-end** — `domain/value-object/target-context.ts`: pure, no I/O, no framework imports.
- **Back-end** — fields: `kind` (`hunt | stage_boss | boss_run | pvp`), resistance profile per
  element, effective HP, incoming damage mix per element, expected fight duration, monster count
  and spawn cadence, and the character constraints (vocation, level, owned items).
- **Back-end** — builders: `fromHunt(huntId, level)` averages the hunt's monsters weighted by spawn
  share; `fromMonster(monsterId, variant)` for a single boss; `fromOpponent(...)` for PVP (doc 13).
- **Back-end** — `variant` applies the server multipliers from the capture's `game_snapshot`
  (`monster 200%`, `boss 150%`, `stageBoss 300%`) rather than hardcoding them.
- **Back-end** — an objective enum shared by all planners: `dps | sustain | ehp | xp_per_hour |
  gold_per_hour`, so "optimize for" is a parameter, not a fork in the code.
- **Front-end** — a context picker component reused by every planner screen.
- **Front-end** — composition surfaces (Hunt Run Planner, Boss Run Planner) moved to doc 07: they
  are pure layout over the capability features, and none of those exist until a planner ships.
- **Database** — none; contexts are derived from reference data, not stored. A `saved_context`
  table for named scenarios is deferred, not planned — no screen in this item needs one.
- **Dependencies** — none.
- **Seeders** — none.

### Technical References:
- Resistance values are percentages where positive = resistant, negative = vulnerable, e.g. Troll
  `{physical 0, energy 20, earth -10, fire 0, ice 0, holy 10, death -10}`.
- The `BASE` vs `OVERRIDE` immunity conflict is closed as `OVERRIDE` — earth landed for 1.7M damage
  across 2,115 hits on a monster `BASE` records as fully immune.
- `hunt.monsters` lists the spawn pool; `maxAlive` and `spawnMs` set the encounter cadence and cap
  kills per hour.
- 42 of 60 hunts declare a `bossKey`; `glooth-cave` does not, yet still spawns `Glooth Bandit Boss`
  — the derivation rule for unnamed bosses is unconfirmed (doc 12).
- Measured effective HP from captures is the ground truth to validate any computed context against.
- Objective functions must state their assumptions inline, per ground rule 4.
- Keeping the context immutable and serializable makes every planner result cacheable by
  `(context hash, snapshot id)`.

## As built
What the breakdown learned that the plan above did not already say. The task folder is gone; this is
the record.

- **`MonsterProfile` is the shape that made gotcha #4 work.** The plan named the constraint — a use
  case never imports another — but not what satisfies it. `domain/value-object/monster-profile.vo.ts`
  holds the per-monster derivation with `fromStats(stats, multipliers)` and `average(weighted)`;
  `fromMonster` wraps one, `fromHunt` averages a pool, and neither builder knows the other exists.
- **`variant` needed its own exposed enum.** The plan treated it as a parameter. It became
  `TargetVariant` (`monster | boss | stage_boss`) with an `enumName`, plus a `VariantMultipliers`
  value object that reads `game_snapshot.monster_mult` verbatim. The enum names the row to read; it
  carries no numbers, so a server retune changes data and not code.
- **Uncertainty is a named field list, not a boolean.** `TargetContext.unverifiedFields` is the
  single source, and construction *rejects* a context that leaves a number undefined without naming
  it — an unverified field is a positive declaration. `isUncertain` is derived from the list.
- **`BASIC_ATTACK_INTERVAL_MS = 2000` is an assumption, stated inline per ground rule 4.** 646 of
  the 933 ability entries in `data/monsters.json` use 2000ms and none describes the basic attack, so
  it is the source's own rhythm. It cancels out of the damage *mix* and only scales the absolute
  per-second figures.
- **Three routes, not one.** `GET /target-contexts/targets` is the catalog, then
  `hunts/:huntId` and `monsters/:monsterId` are separate — their parameter sets differ (a hunt takes
  `level`, a monster takes `variant`) and folding them into one route would have made both optional.
- **Response shaping went through `entry-point/http/mapper/target-context.mapper.ts`**, not a static
  factory on the DTO. Doc 17 flagged the two older DTOs as drift; this feature did not add a third.
- **The front-end landed as a new `planner/` feature**, not inside `capture/` — picker, summary,
  page, formatters and its own `planner-imports.architecture.test.ts`. Every later planner screen
  joins it rather than starting a folder.
- **The report wave restack rode along** (task 05): `capture-report.page.tsx` and
  `capture-diff.page.tsx` both render segments stacked in run order, trash then boss, blended last.

## Blockers:
- Boss stat derivation is unresolved (doc 12); until then `stage_boss` and `boss_run` contexts carry
  a stated uncertainty rather than a number. **Shipped as planned** — the multiplier is applied and
  the affected fields are named in `unverifiedFields`, never returned bare.
- PVP context has no data source yet (doc 13). `fromOpponent` was not built; `pvp` exists on
  `TargetContextKind` and nothing constructs it.
