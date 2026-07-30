# 27 — AI build suggestion: spell rotation

**Depends on:** 07, 24 · **Status:** not-started · **Estimate:** 6

## Context
- The rotation section of the AI build suggester: given the hunt, the goal and what the character can
  actually cast, propose the spell ordering and the `minMobs` thresholds to configure in the Helper.
- This is the section with the most measured ground truth behind it. Doc 07 turns `fx.cd` and
  `cast_event` into casts per spell, GCD occupancy, idle gaps, damage per cast and casts that fired
  below their configured `minMobs`. The model is not guessing at what the rotation does — it is being
  handed what it did, across every capture in the hunt.
- That makes the reasoning a comparison rather than a prediction: here is what you configured, here is
  what fired, here is what it earned, here is what to change.
- It is the section furthest from shipping. It needs doc 22 seeded and doc 07 built before it has
  inputs at all.

## Technical Details:
- **Back-end** — a `rotation` section on doc 24's envelope: the proposed spell ordering with a
  `minMobs` per slot, the spells to drop, and the rationale.
- **Back-end** — the prompt's stable prefix carries the spells the character can cast, keyed by their
  exact `words` string, with `group`, `gcd`, cooldown, mana and element. The volatile suffix carries
  the configured rotation, doc 07's measured `rotation_stat` roll-up for the hunt, and the goal.
- **Back-end** — the model returns `words` strings and `minMobs` values only. A returned `words` that
  matches no seeded spell, or a spell the character's vocation cannot cast, is rejected and fed back.
- **Back-end** — the proposal is validated against slot count and the attack-group cooldown, so it
  cannot suggest a rotation that cannot physically fire.
- **Back-end** — wasted GCD and casts that fired below `minMobs` are the strongest signal in the
  input and must reach the model explicitly, not be left to be inferred from cast counts.
- **Front-end** — a rotation panel on doc 24's page: configured versus proposed per slot, the measured
  damage share behind each change, and the rationale.
- **Database** — none. `rotation_stat` and `snapshot_rotation` come from doc 07.
- **Dependencies** — none beyond docs 07 and 24.
- **Seeders** — none; spells come from doc 22.

### Technical References:
- `docs/roadmap/07-rotation-analysis.md` — `rotation_stat(capture_id, character_id, spell_id, casts,
  gcd_ms_total, damage_attributed, avg_damage_per_cast)` and `snapshot_rotation(snapshot_id, slot,
  spell_id, min_mobs)` are this item's inputs.
- `fx.cd` shape: `{slot, words, cd, group, gcd}`; `slot` is the party-member index, identical to
  `fx.atk.memberId`.
- `characters.list` returns the configured rotation with `minMobs` per slot, plus the Helper config —
  that is the "before" the proposal is a diff against.
- Spell words are the join key and must match the wire string exactly (doc 22).
- `group: "attack"` with `gcd: 2000` — the attack-group cooldown. Sorcerer `Momentum` has an 18% chance
  on auto-attack to cut 2s off every spell cooldown, which against a 2s group cooldown means a proc
  *erases* the wait rather than shortening it. A rotation proposed without that is wrong for Sorcerers.
- `item.augments` boosts named spells — e.g. `moonlight nectar` gives `+6 dmg` to ten specific spells —
  so rotation and gear interact and doc 28's choices can change this section's answer.
- Rune casts (`adori mas flam`) consume charges and gold; cost per cast belongs in the reasoning for
  a `gold_per_hour` goal.
- Measured auto-attack interval: 1606.43 ms, non-integer.
- Doc 07's own blocker: damage attribution from cast to hit is inference, not a wire fact.

## Open questions:
- **Grill this with `/roadmap-plan-item` before `/roadmap-task-breakdown`.**
- Whether `minMobs` should be proposed at all, or left to the player — it depends on spawn cadence and
  `maxAlive`, which the target context has, but it is the setting most likely to be wrong in a way the
  player notices.
- Whether a rotation proposal that contradicts the measured best performer should be allowed, and how
  it justifies itself when it does.

## Blockers:
- **Doc 22 must be seeded first.** Without `spell` rows keyed by `words`, doc 07 does not exist and
  this section has no vocabulary.
- Doc 07's attribution window needs validating against a capture where only one spell was active;
  until then damage-per-cast is inferred and the rationale must say so.
