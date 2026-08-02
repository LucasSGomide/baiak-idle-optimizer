# 03 — Special-effect scoring on the blue scale

**Roadmap:** [33](../../roadmap/33-talent-planner-revamp.md) · **Scope:** back-end · **Depends on:** 02

## Context

- 26 of the 40 distinct effect keys across the five trees carry a `special_*` effect, and none of
  them is an additive stat. Task 02's green scale cannot price them: there is no measured conversion
  between "+1.5% attack" and "cleave hits one more target".
- Roadmap 32 exists because that conversion does not exist. Painting both scales green would be
  exactly the confidently-wrong ranking doc 10 rejected. **Two scales, never merged** — additive
  nodes green, `special_*` nodes blue, and nothing in this slice produces a single combined number.
- Three specials score **nothing** and render uncoloured. Dark green means "bad pick", and unrated
  is not that.
- What makes a blue score possible at all is that most specials compose with something already
  measured: the resistance law, `concurrentTargets` off the target context, or a plain probability.

## Technical details

- **Back-end** — special-effect modelling: `special_precision` ≈ +X% output; `special_slash` /
  `special_chain` = per-hit share × (`concurrentTargets` − 1), straight off the target context;
  `special_element_pierce` composes exactly with the proven resistance law; `special_dodge` ≈
  1/(1−p) EHP; `special_execute` ≈ 40% × 25% under a flat-damage-over-the-fight assumption named in
  `unverifiedFields`. `special_tactics`, `special_momentum` and `special_gift_of_life` score
  **nothing** and render uncoloured.
- **Back-end** — **two scales, never merged before 32 lands.** Additive stat nodes score on the
  green scale, `special_*` nodes on a separate blue one. There is no measured conversion between
  them. 32 is now `done` and did **not** deliver one: it measured six stats, none of which prices a
  special against a stat point.
- **Back-end** — path cost applies on the blue scale too. A blue node behind unmet prerequisites is
  scored through the same chain rule as task 02, so an unreachable special is priced, not hidden.
- **Back-end** — `special_tactics` stays unscored **regardless of 32**. `nodes.json` says
  "+100 tactics levels per rank" and nothing in `wiki/` says what a tactics level does — even though
  32 measured its damage effect (+3.9% on the knight, null on the paladin), the mechanism is
  undocumented and a blue tier would assert an understanding nobody has.
- **Back-end** — `special_gift_of_life` is unscored because no party death is recorded anywhere;
  roadmap 35 owns the collection and the weight.
- **Back-end** — `special_execute`'s assumption is permanent, not provisional: `combat-event.entity
  .ts:21` records `killed` but never the target's remaining HP, so time-in-execute-window is
  unrecoverable from any capture, existing or future.

## Acceptance criteria

- [x] `(unit)` a `special_*` node's score is reported on a scale tagged distinct from the additive
      one, and no API surface or domain getter returns the two summed
- [x] `(unit)` `special_slash` and `special_chain` scale with `concurrentTargets` − 1, so against a
      single monster (`concurrentTargets` 1) they score zero, and higher on a hunt with a larger
      `maxAlive`
- [x] `(unit)` `special_element_pierce` composes with the resistance law: worth more against a
      high-resist target and nothing against a zero-resist one
- [x] `(unit)` `special_dodge` scores as `1/(1−p)` EHP and contributes only to defensive filters
- [x] `(unit)` `special_precision` scores as a percentage of output, and a rank of it against a
      target the filter weights at zero scores zero
- [x] `(unit)` `special_execute` scores under the flat-damage assumption **and** the result names
      that assumption in `unverifiedFields` — a score that omits it is refused
- [x] `(unit)` `special_tactics`, `special_momentum` and `special_gift_of_life` come back unrated,
      distinguishable from a scored zero, each naming why it is unrated
- [x] `(unit)` a blue node behind unmet prerequisites is priced through task 02's chain rule rather
      than dropped
- [x] `(integration)` over the real seeded trees, every node carrying a `special_*` effect resolves
      to either a blue score or an explicit unrated reason — none falls through silently

## References

- `.claude/skills/tibia-idle-build/scripts/nodes.json` — 40 distinct effect keys across all five
  trees, 26 nodes carrying a `special_*`. The source of which specials exist.
- `packages/api/src/domain/value-object/target-context.vo.ts:42` — `concurrentTargets` is `maxAlive`
  for a hunt and 1 for a monster; this is the whole input for cleave and chain scoring.
- `docs/explorations/07-damage-formula.md` — `dealt = floor(base × (1 − resist/100))` over 7,179
  hits; `special_element_pierce` composes with this and must not re-derive it.
- `packages/api/src/domain/value-object/objective-weighting.vo.ts` — `UNVERIFIED_STAT_KEYS`,
  `DAMAGE_MODEL`, and the rule that a score naming nothing unverified while leaving terms unpriced
  is refused.
- `packages/api/src/domain/entity/combat-event.entity.ts:21` — records `killed` but never remaining
  HP, so `special_execute` cannot be measured, only assumed. Permanent unless the capture shape
  changes.
- `measurements/2026-08-01-ab-stat-weights.md` §3 and §5 — `special_tactics` measured +3.9% on the
  knight and null on the paladin; a damage number without a mechanism, which is why it stays
  unrated here.
- [Roadmap 35](../../roadmap/35-party-wipes-and-death-history.md) — owns the death signal
  `special_gift_of_life` would need.
- `docs/architecture-api.md`, `docs/naming.md`.

## Implement with

`/api-feature`
