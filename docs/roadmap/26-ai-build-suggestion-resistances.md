# 26 — AI build suggestion: resistances

**Depends on:** 24 · **Status:** not-started · **Estimate:** 5

## Context
- The only section of the AI build suggester whose data is entirely seeded and whose reasoning needs
  no planner underneath it. `monster_resist`, the incoming damage mix and `TargetContext` all shipped
  with doc 06, so this can land immediately after the foundation.
- It answers the question that shapes every gear and talent choice downstream: **which elements is
  this hunt actually hitting you with, and which are worth stacking against.** Getting this section
  first means the later sections have a stated defensive target to argue with rather than deriving
  their own.
- The reasoning is genuinely judgement. A hunt's damage mix is a distribution, absorb sources are
  finite, and protection stacks multiplicatively — so "the biggest number wins" is wrong, and the
  right answer depends on what is already stacked.

## Technical Details:
- **Back-end** — a `resistances` section on doc 24's envelope: a ranked list of elements to stack
  against, each with the share of incoming damage it accounts for, what the snapshot already absorbs,
  and the rationale.
- **Back-end** — the prompt's stable prefix carries the hunt's `TargetContext`: resistance profile per
  element, incoming damage mix, effective HP, expected fight duration, monster count and spawn cadence.
  The volatile suffix carries the snapshot's current absorb vector and the goal.
- **Back-end** — `unverifiedFields` from the target context reaches the model verbatim. A boss-derived
  figure that doc 12 has not resolved must be labelled uncertain in the prompt and in the rationale,
  never presented as measured.
- **Back-end** — the model ranks and explains; it does not compute absorb totals or damage shares.
  Those come from the target context and the snapshot, and the response is validated against the seven
  `Element` members so an invented element is rejected.
- **Back-end** — the section states which elements the hunt does **not** use, since a player stacking
  a resistance the hunt never deals is the common, invisible waste.
- **Front-end** — a resistances panel on doc 24's page: the ranked elements, current versus suggested,
  and the rationale.
- **Database** — none.
- **Dependencies** — none beyond doc 24.
- **Seeders** — none.

### Technical References:
- `packages/api/src/domain/value-object/target-context.vo.ts` and `monster-profile.vo.ts` — the whole
  input, already built. `fromHunt(huntId, level)` averages the hunt's monsters weighted by spawn share.
- `packages/api/src/domain/value-object/element.enum.ts` — the seven elements the response is validated
  against.
- Resistance values are percentages where positive = resistant, negative = vulnerable, e.g. Troll
  `{physical 0, energy 20, earth -10, fire 0, ice 0, holy 10, death -10}`.
- The `BASE` vs `OVERRIDE` immunity conflict is closed as `OVERRIDE` — earth landed for 1.7M damage
  across 2,115 hits on a monster `BASE` records as fully immune. The prompt must carry the resolved
  value, not the conflicting one.
- Protection sources stack **multiplicatively** (`docs/knowledge-base/wiki/01`) — additive reasoning overstates stacked
  resistances, and the prompt has to say so or the model will add them.
- `BASIC_ATTACK_INTERVAL_MS = 2000` is a stated assumption (doc 06 as-built): it cancels out of the
  damage *mix* and only scales absolute per-second figures.
- Measured effective HP from captures is the ground truth to validate a computed context against.
- Doc 06 as-built: `unverifiedFields` is a named list, not a boolean; construction rejects an
  undefined number that is not named.

## Open questions:
- **Grill this with `/roadmap-plan-item` before `/roadmap-task-breakdown`.**
- Whether the hunt-level capture aggregation (doc 24) should override the derived damage mix when real
  captures disagree with the reference data. Measured beats modelled, but only where the sample is big
  enough.
- Whether this section should rank by damage share alone, or by damage share against the marginal cost
  of obtaining each resistance — the latter needs gear (doc 28) and drags the dependency forward.

## Blockers:
- Boss stat derivation is unresolved (doc 12), so `stage_boss` and `boss_run` contexts carry stated
  uncertainty rather than numbers. This section must surface that rather than smoothing over it.
