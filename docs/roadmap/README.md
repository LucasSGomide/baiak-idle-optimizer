# Roadmap

Committed work. One doc per item, numbered on creation — **the number is a permanent ID, never
renumbered**. Ordering lives in this table only.

**Rules**

- Every table below is generated from the docs' metadata headers (`Depends on` / `Status` /
  `Estimate`) by `make roadmap-sync`. **Edit the doc, not the table** — `make check-fast` fails on a
  stale or hand-edited row.
- Sections: **Ready** (every dependency `done`, not yet finished) first, then **Blocked**, each by
  estimate desc, ties by number asc. Then **Parked**. **Done** last — a shipped log, sorted by
  number asc, and the only place `done` items appear.
- `Depends on` is roadmap numbers only. `—` means nothing blocks it.
- Status: `not-started` · `in-progress` · `parked` · `done`. It is derived from the item's task
  checkboxes whenever a breakdown is open. Blocked is always derived, never stored.
- Add items with `/roadmap-plan-item`. Refresh everything derived with `/roadmap-sync`.
- The prose above is hand-written and says **why** the next item is next. The table sorts by
  estimate; that sort is not a priority.

**Next up: [43](43-damage-formula-collection-and-fit.md) — the other half of what the clearing
sequence was cleared for, now that [49](49-attack-speed-on-a-standalone-boss.md) is parked on a
recording constraint rather than on code.**
Nothing in the table is blocked by an unknown — every Blocked row waits on ordinary work. The knot
is that **everything answering "what is a stat worth" depends on three defects, none of which is the
main subject of the item it sits in.** In order:

1. ~~[50](50-load-wave-less-boss-captures.md)~~ — **done 2026-08-06.** All four boss runs are
   loaded: 8,786 combat entries and 2,533 attack ticks, none dropped, and `capture:reload` can
   re-derive any capture from its stored file. It discharged [12](12-boss-run-support.md)'s first
   blocker and made [49](49-attack-speed-on-a-standalone-boss.md) runnable.
2. ~~[48](48-stat-key-vocabulary-and-imbuement-flattening.md)~~ — **done 2026-08-07.** Rolled
   attributes are keyed on `game_id` and imbuements flatten, so a fit now runs against a vector
   with its terms in it. Two keys stay deliberately unpriced (`onslaught`, `mpRegenPct`) and say so
   rather than scoring zero in silence. It discharged two of
   [40](40-build-model-and-stat-registry.md)'s four blockers.
3. ~~[51](51-capture-repository-return-shapes.md)~~ — **done 2026-08-07.** The capture repository
   speaks only aggregates, and the guard that is supposed to enforce that now denies by default
   instead of looking for a `*ReadModel` suffix. 52's writes land on a conforming shape.
4. ~~[52](52-attribute-combat-events-by-missile-id.md)~~ — **done 2026-08-07.** A hit now carries
   the ability that produced it, so a per-action number stops being a ratio over an unknown mixture
   — for the paladin, which is the character 49 needs. The knight's melee stays unattributed by
   construction, and says so in a null rather than a bucket.
5. Now runnable, and the reason for the sequence: [43](43-damage-formula-collection-and-fit.md).
   [49](49-attack-speed-on-a-standalone-boss.md) is code-ready but **parked**: each boss can only be
   fought once per day, so its A/B has to be recorded as matched pairs across two days, and that
   session has not happened. Its own Blockers section carries the design.

After that, back to the normal flow, starting with [24](24-ai-build-suggestion-foundation.md), the
AI build suggester's foundation: 25–29 each add one section on top of it, in the order talents →
resistances → rotation → gear → imbuements, and it consumes [10](10-talent-planner.md)'s
deterministic core, which is now `done`.

~~[54](54-snapshot-links-decay-as-captured-at-moves.md)~~ — **done.** `captured_at` is frozen, so a
capture's provenance stops rotting under it. The damage already done is permanent: 77 of the 79
captures with a start link have a rotted one, collapsed onto 29 distinct snapshots, and they cannot
be repaired because the timestamps they were chosen against are gone. Every measurement item
downstream reads those links.
[`known-limitations.md`](../knowledge-base/known-limitations.md) is the register of what else to
distrust in the meantime.

**[49](49-attack-speed-on-a-standalone-boss.md)'s breakdown stays open while parked**, at 2 of 5
tasks: the two analysis tools are built and everything left waits on a recording session. A first
attempt (captures 88–94) is recorded and unusable; why, and the matched-pairs design that replaces
it, are in that item's Blockers.

[22](22-seed-spells.md) and [23](23-seed-imbuements.md) seeded 107 spells
and 22 imbuements × 3 tiers from the bundle, which is what made [07](07-rotation-analysis.md) and
[40](40-build-model-and-stat-registry.md) startable.

[35](35-party-wipes-and-death-history.md) now owns everything death-shaped end to end — **39 was
merged into it on 2026-08-02** and its number is retired. The `hp = 0` signal it was all written
against is a mana shield absorbing a hit, not a character dropping, so 35 starts at collection: its
first open question costs one recording session and no code. It needs a grilling before a breakdown.
[38](38-capture-data-collection-gaps.md) is `done` and both its numbers now make sense.
`attackSpeedPct` really is worth nothing while the party's damage is bound by what is alive to hit,
and the crit multiplier was never a stat — it was a ratio over a multimodal ability mix. It left
three items behind: [48](48-stat-key-vocabulary-and-imbuement-flattening.md) (14 of 32 rolled
attributes priced at zero, imbuements never flattened),
[50](50-load-wave-less-boss-captures.md) and [49](49-attack-speed-on-a-standalone-boss.md) (does the
zero survive a fight where nothing runs out to hit). `make attack-reconcile` and
`make crit-multiplier` re-run both measurements.

[47](47-boss-filter-and-grid-polish.md) shipped the last native `<select>` out of the app and left
`shared/ui/multi-select.tsx` behind — a checkbox dropdown any filter can now reuse.
[56](56-boss-filter-drawer-and-paging.md) is the boss page outgrowing that row of controls: it moves
the filters into an overlay drawer, adds class / item-type / level-range, and — the part that is new
rather than more of the same — filters the **drops inside a card**, so a druid sees the rods instead
of 65 rows he cannot equip. That needs an `itemTypes` field on the API's item DTO, because "a rod is
a druid's wand" is a rule and `boss-filter.util.ts` may not hold one.

[45](45-knowledge-base-folder-consolidation.md) put `wiki/`, `builds/`, `party.md` and the A/B stat
weights under `docs/knowledge-base/`, so the repo root now carries only `packages/`, `docs/`,
`scripts/`, `tools/`, `data/` and `api/`.

Still queued: [20](20-capture-refresh-button.md) capture refresh button, which needs re-planning
first — it was written against `CAPTURE_SOURCE_ROOT` and a folder of unloaded `.ndjson` files, and 19
deleted both. The table sorts by estimate; the sort is not a priority, these lines are.

**Items 22–29 were written from a design conversation, not a grilling.** Each carries an
`## Open questions:` section, and every one of them says the same thing: run `/roadmap-plan-item`
before `/roadmap-task-breakdown`. **22 and 23 are the exceptions** — their open questions were
answered during their breakdowns on 2026-08-03 and each section is now `## Resolved at breakdown`.

**[40](40-build-model-and-stat-registry.md)–[44](44-damage-and-survivability-prediction.md) are the
Path-of-Building line**, planned together on 2026-08-03. 40 builds the back-end (saved builds, a
seeded stat-key registry with per-key combination rules, one stateless evaluate endpoint); 41 is the
**Builds** tab that deletes `/characters` and folds it in; 42 adds hypothetical item rolls; 43 runs
the already-written `docs/damage-formula-data-collection.md` protocol and fits the base roll; 44
turns that into predicted damage and effective HP. **22's breakdown found the per-spell `dmg` and
`heal` formulas inline in the bundle as arrow functions** — 43 and 44 should read them before fitting
anything from measurements alone. The editor half deliberately ships no damage
figure — see `explorations/07`. [08](08-gear-planner.md) and [09](09-imbuement-planner.md) stay as
the suggestion layer on top of 40.

## Ready

| # | Item | Est | Depends on | Status |
|---|---|---|---|---|
| [24](24-ai-build-suggestion-foundation.md) | AI build suggestion: foundation | 9 | 03, 05, 06, 16 | not-started |
| [07](07-rotation-analysis.md) | Rotation analysis | 8 | 02, 04, 06, 22 | not-started |
| [08](08-gear-planner.md) | Gear planner | 8 | 02, 03, 06 | not-started |
| [40](40-build-model-and-stat-registry.md) | Build model, stat registry and the evaluate endpoint | 8 | 03, 23 | not-started |
| [11](11-hunt-selector.md) | Hunt selector | 7 | 02, 03, 06 | not-started |
| [43](43-damage-formula-collection-and-fit.md) | Damage formula: collection and fit | 7 | 19, 34 | not-started |
| [12](12-boss-run-support.md) | Boss run support | 6 | 04, 37 | not-started |
| [14](14-attribute-effectiveness.md) | Attribute effectiveness and build tier list | 6 | 03, 04, 05 | not-started |
| [35](35-party-wipes-and-death-history.md) | Deaths: collection, wipes and history | 6 | 04, 19 | not-started |
| [56](56-boss-filter-drawer-and-paging.md) | Boss filter drawer, drop-level filtering and paging | 6 | 37, 47, 55 | in-progress |
| [20](20-capture-refresh-button.md) | Capture refresh button | 3 | 04, 16 | not-started |

## Blocked

| # | Item | Est | Depends on | Status |
|---|---|---|---|---|
| [41](41-builds-tab.md) | The Builds tab: characters folded in, live totals | 9 | 33, 40 | not-started |
| [09](09-imbuement-planner.md) | Imbuement planner | 7 | 02, 03, 06, 08, 23 | not-started |
| [44](44-damage-and-survivability-prediction.md) | Damage output and survivability prediction | 7 | 41, 43 | not-started |
| [25](25-ai-build-suggestion-talents.md) | AI build suggestion: talents | 6 | 10, 24 | not-started |
| [27](27-ai-build-suggestion-rotation.md) | AI build suggestion: spell rotation | 6 | 07, 24 | not-started |
| [28](28-ai-build-suggestion-gear.md) | AI build suggestion: gear | 6 | 08, 24 | not-started |
| [29](29-ai-build-suggestion-imbuements.md) | AI build suggestion: imbuements | 6 | 09, 24 | not-started |
| [42](42-custom-item-roll-editor.md) | Custom item roll editor | 6 | 41 | not-started |
| [26](26-ai-build-suggestion-resistances.md) | AI build suggestion: resistances | 5 | 24 | not-started |

## Parked

| # | Item | Est | Depends on | Status |
|---|---|---|---|---|
| [49](49-attack-speed-on-a-standalone-boss.md) | Does attack speed pay on a boss? The context-dependent weight | 5 | 50 | parked |
| [13](13-pvp-arena.md) | PVP / arena support | 3 | 04, 06 | parked |

## Done

| # | Item | Est | Depends on | Status |
|---|---|---|---|---|
| [01](01-database-foundation.md) | Database foundation | 10 | — | done |
| [02](02-reference-data-ingest.md) | Reference data ingest | 9 | 01 | done |
| [03](03-character-snapshots.md) | Character snapshots and stat flattening | 9 | 01, 02 | done |
| [04](04-capture-ingestion.md) | Capture ingestion | 10 | 01, 02, 03 | done |
| [05](05-combat-analytics.md) | Combat analytics | 9 | 03, 04 | done |
| [06](06-target-context.md) | Target context contract | 7 | 02 | done |
| [10](10-talent-planner.md) | Talent planner | 8 | 02, 03, 06 | done |
| [15](15-capture-pipeline-decomposition.md) | Capture pipeline decomposition | 11 | — | done |
| [16](16-front-end-foundation.md) | Front-end foundation: UI primitives and feature folders | 8 | — | done |
| [17](17-architecture-guardrails-alignment.md) | Architecture guardrails alignment | 7 | — | done |
| [18](18-character-sync-button.md) | Character sync button | 2 | 03, 16 | done |
| [19](19-recorder-control.md) | Recorder control from the game page | 8 | 04 | done |
| [21](21-hunt-name-on-every-capture.md) | Hunt name on every capture | 3 | 19 | done |
| [22](22-seed-spells.md) | Seed spells | 5 | — | done |
| [23](23-seed-imbuements.md) | Seed imbuements | 5 | — | done |
| [30](30-docs-and-ci-revamp.md) | Documentation and CI revamp | 3 | — | done |
| [31](31-remove-resist-conflict-audit-table.md) | Remove the resist-conflict audit table | 2 | — | done |
| [32](32-controlled-respec-ab-runs.md) | Controlled respec A/B runs | 7 | 04, 05, 34 | done |
| [33](33-talent-planner-revamp.md) | Talent planner revamp: node graph, worth-it filters, import | 9 | 10, 32 | done |
| [34](34-capture-recording-hygiene.md) | Capture recording hygiene: snapshots, naming, deletion | 5 | 19 | done |
| [36](36-userscript-auto-update.md) | Userscript auto-update and a local edit loop | 3 | 19 | done |
| [37](37-boss-catalog.md) | Boss catalog | 4 | 02, 16 | done |
| [38](38-capture-data-collection-gaps.md) | Capture data collection gaps | 3 | 19 | done |
| [45](45-knowledge-base-folder-consolidation.md) | Consolidate the knowledge base under docs/ | 3 | — | done |
| [46](46-sprite-images.md) | Item and monster sprites on every screen that names one | 3 | 02, 16, 37 | done |
| [47](47-boss-filter-and-grid-polish.md) | Boss filter controls and grid polish | 3 | 37 | done |
| [48](48-stat-key-vocabulary-and-imbuement-flattening.md) | Reconcile the stat-key vocabulary and switch imbuement flattening on | 3 | — | done |
| [50](50-load-wave-less-boss-captures.md) | Load wave-less boss captures, and re-load one from its stored file | 4 | — | done |
| [51](51-capture-repository-return-shapes.md) | Capture repository return shapes, and a guard that actually checks them | 3 | — | done |
| [52](52-attribute-combat-events-by-missile-id.md) | Attribute combat events to the ability that produced them | 7 | 51 | done |
| [53](53-captures-table-revamp.md) | Captures table: paging, filters and a row action menu | 5 | 34, 47 | done |
| [54](54-snapshot-links-decay-as-captured-at-moves.md) | Snapshot links decay because `captured_at` moves | 3 | — | done |
| [55](55-boss-drop-details-and-fixed-cards.md) | Boss drop details and fixed-height cards | 4 | 02, 37 | done |
