# 44 — Damage output and survivability prediction

**Depends on:** 41, 43 · **Status:** not-started · **Estimate:** 7

## Context
- Docs 40–42 answer "what stats does this build have". This answers "what does that do to me" —
  predicted damage per second against a target, and how much incoming damage the build survives.
  It is the number a Path of Building user actually reads.
- Deliberately last. `explorations/07` and doc 10 both refused to ship a damage figure without the
  formula, on the grounds that a confidently wrong ranking is worse than an openly uncertain one:
  points get spent on it and a respec costs gold. Doc 43 removes that objection or this item does
  not ship.
- The defensive half is closer to ready than the offensive half: resistance is proven exactly and
  `TargetContext` already carries unclamped resistances, including the negative ones that amplify.

## Technical Details:
- **Back-end** — damage out: apply doc 43's fitted coefficients per source (auto-attack,
  single-target spell, area spell, weapon element proc), then the proven resistance law
  `floor(base × (1 − resist/100))` against the selected target, then crit and attack-speed terms
  from the build's stat vector.
- **Back-end** — the target becomes explicit again here, and this is where doc 41's removed picker
  comes back: element weighting is meaningless flat, since `explorations/07` shows a monster at 90%
  resist takes a tenth. `objective-weighting.vo.ts`'s `weightFor` is the existing scaling.
- **Back-end** — damage in: effective HP from max HP, mana shield, armour, and per-element absorb
  composed **multiplicatively** per doc 40's registry, against the target context's outgoing damage
  mix. `monster_resist` — already the merged `BASE`/`OVERRIDE` result — and doc 06's context are the
  existing inputs.
- **Back-end** — every figure carries its assumptions in `unverifiedFields`, the mechanism doc 06
  established for `expectedFightDurationMs`. A prediction with no stated assumption set is not
  shippable output.
- **Back-end** — area spells are a different regime: `explorations/07` measured burst 6.0–6.3 for
  `exevo gran mas tera`, so a per-hit figure understates a wave build. `concurrentTargets` from
  `target-context.vo.ts:42` is the multiplier, `maxAlive` for a hunt and 1 for a monster.
- **Back-end** — boss and trash are separate regimes (300% defence per doc 14); predict them
  separately rather than averaging.
- **Front-end** — a prediction panel on the Builds screen beside the totals, moving on every edit
  through the same evaluate call, showing predicted DPS and effective HP with their assumptions and
  their measured error from doc 43's validation.

### Technical References:
- `docs/explorations/07-damage-formula.md` — the resistance law, the four sources, the burst
  signatures, and the unclamped negative resistance finding (Lost Soul at −25 takes 1.25×).
- `packages/api/src/domain/value-object/target-context.vo.ts:42` — `concurrentTargets`.
- `packages/api/src/domain/value-object/objective-weighting.vo.ts` — `weightFor` already scales
  element damage by resistance.
- `docs/knowledge-base/wiki/04-vocacoes.md` — `Max HP = 100 + (HP/level) × level`, the only published survivability
  formula, and "follows classic Tibia" as the shape lead for the rest.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:69` — multiplicative protection composition, which is the whole of the
  defensive calculation.
- `item.m_shield_flat`, `item.m_shield_pct`, `item.mana_shield` — mana shield is an item property
  already in the catalog, and `explorations/README` notes an `hp = 0` capture signal is a mana shield
  absorbing a hit, not a death.
- `docs/roadmap/33-talent-planner-revamp.md` — the special-effect models (`special_precision`,
  `special_slash`, `special_chain`, `special_dodge`) this must stay consistent with.

## Blockers:
- **Doc 43 may not fully close.** If the fit separates a weapon term but not a level term, this item
  ships a partial prediction or none; that call is made after 43 reports, not now.
- **`attackSpeedPct` measured 0** in doc 32's A/B runs, and `stat-calibration-sanity.integration.test.ts`
  asserts it. A DPS model with an attack-speed term that contradicts the only measurement of it is
  worse than one without.
- **Incoming damage per monster is not modelled anywhere.** The target context carries resistances
  and concurrency but no attack rate or damage range, so effective HP converts to survival time only
  once that is captured — a data question, not a code one.
- **Three of doc 33's specials stay unscored** (`special_tactics` undocumented, `special_momentum`,
  `special_gift_of_life` — the last dropped from doc 32 because no party death is recorded anywhere).
  Any build using them is predicted low, and the screen has to say so.
