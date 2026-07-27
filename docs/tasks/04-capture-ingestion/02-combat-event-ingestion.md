# 02 — `combat_event` ingestion and actor resolution

**Roadmap:** [04](../../roadmap/04-capture-ingestion.md) · **Scope:** back-end · **Depends on:** 01

## Context
- The bulk of a capture: ~34k `combatlog` entries per 2h run, the rows every damage, healing and
  survivability question in doc 05 reads from. Kept separate from the small `fx` tables because the
  volume, the actor resolution and the foe join are all specific to it.

## Technical details
- **Database** — `combat_event(wave_id, character_id, kind, foe_name, monster_id, element, amount,
  hp, mana, crit, fatal, killed, at)` — kinds `dealt | taken | healOther | healSelf | potion`.
- **Database** — the kind and element enums get an explicit `enumName` shared across all usages
  (non-negotiable 3 / gotcha #2). Rows cascade on wave delete.
- **Back-end** — actor resolution: `combatlog` identifies the actor by vocation string only. It
  resolves to a character because the game forbids two characters of the same vocation in one
  party. Verified: `exura sio` (slot 1) = 576 casts = 576 `healOther`.
- **Back-end** — entry kinds and fields: `dealt {voc, foe, amount, el, crit, fatal, killed}`,
  `taken {voc, foe, el, mana, hp, crit}`, `healOther {voc, target, amount}`,
  `healSelf {voc, amount}`, `potion {voc, amount, mana}`. Absent fields stay null, never zero.
- **Back-end** — **wire format, verified against the real captures.** A `combatlog` frame's
  `payload` is an **array** of entries, and each entry discriminates on **`k`**, not `kind`:
  `{"kind":"msg","type":"combatlog","payload":[{"k":"dealt","voc":"paladin",…}],"t":1784940243911}`.
  The entry carries no timestamp of its own — every entry in a frame takes the frame envelope's `t`.
  `foe` is an object, `{"kind":"mob","name":"Glooth Brigand"}`, so the display name is `foe.name`.
  `potion` marks which pool it refilled with a boolean `mana`, not a mana amount.
- **Back-end** — `foe.name` is the **display** name (`Glooth Bandit`), joinable to `monster.name`;
  boss variants append ` Boss` and have no monster row, so `monster_id` stays null while `foe_name`
  is always written — see doc 12.
- **Back-end** — each entry is attributed to the wave live at its timestamp, from the segmentation
  task 01 produced. An entry before the first `log` frame belongs to no wave and is dropped with a
  counted log line.
- **Back-end** — volume budget: ~28k rows/hour of play; 100 hours ≈ 2.8M rows. Insert in batches
  inside the load transaction; no row-at-a-time round trips.
- **Back-end** — a vocation string with no character in the capture's party is a data problem, not
  a crash: log it with structured context (non-negotiable 6) and skip the entry.

## Acceptance criteria
- [ ] `(integration)` the migration creates `combat_event` with FKs to `wave` and `character`, the
      kind enum carrying an explicit `enumName` (gotcha #2), cascading on wave delete
- [ ] `(unit)` each of the five kinds maps its own fields — `dealt` keeps `amount`/`crit`/`fatal`/
      `killed`, `taken` keeps `hp`/`mana`, `potion` keeps `amount`/`mana` — and absent fields are null
- [ ] `(unit)` a `voc` string resolves to the party character of that vocation
- [ ] `(unit)` a `voc` with no matching character is skipped and logged through `new Logger(X.name)`
      with structured context, not thrown (non-negotiable 6)
- [ ] `(integration)` `foe_name` `Glooth Bandit` resolves to its `monster` row; `Glooth Bandit Boss`
      stores `foe_name` with a null `monster_id`
- [ ] `(integration)` an entry timestamped inside a wave lands on that wave; one before the first
      `log` frame is dropped, not attached to wave 1
- [ ] `(integration)` a fixture capture's entries all persist in one transaction and a mid-file
      failure leaves no `combat_event` rows
- [ ] `(unit)` the `CombatEvent` domain object and its mapper import nothing from
      `config/database/schemas/` (gotcha #3)

## References
- `combatlog` entry kinds and fields: `dealt {voc, foe, amount, el, crit, fatal, killed}`,
  `taken {voc, foe, el, mana, hp, crit}`, `healOther {voc, target, amount}`, `healSelf {voc, amount}`,
  `potion {voc, amount, mana}`.
- `foe.name` is the display name, joinable to `monster.name`; boss variants append ` Boss` — doc 12.
- Observed rates: 33,768 combatlog entries / 123 min.
- `docs/gotchas.md` #2 (`enumName`), #3 (domain ≠ schema).
- `docs/architecture-api.md` — Persistence, repository vs DAO, transaction boundary.

## Implement with
`/api-feature`, tests via `/api-test`
