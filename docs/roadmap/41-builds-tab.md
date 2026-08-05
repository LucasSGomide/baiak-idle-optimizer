# 41 — The Builds tab: characters folded in, live totals

**Depends on:** 33, 40 · **Status:** not-started · **Estimate:** 9

## Context
- Today a character's build is split across two screens that never meet: `/characters` shows what
  you actually have, `/planner/talents` shows what you could allocate. Neither shows equipment, and
  neither answers "what does this change do to my numbers".
- This item kills `/characters` and renames Talents to **Builds**: one screen where you pick a
  character, load their real build, change it, and watch the totals move. That is the whole feature
  — the editor, not a recommender. Suggestions stay with docs 08 and 09.
- A build must also be creatable from nothing — vocation and level only, empty gear and talents —
  so a build can be planned for a character that does not exist yet.
- Doc 40 already computes everything. This item is assembly plus a deletion.

## Technical Details:
- **Front-end** — `/builds` replaces `/planner/talents`; the `/characters` route and
  `characters.page.tsx` are deleted. `CharacterStatePanel` and `CharacterSyncButton` move into the
  Builds feature; sync stays available, since a stale snapshot is the main reason a build looks
  wrong.
- **Front-end** — build source is a picker with three modes: a character (loads the latest
  snapshot), a saved build, or from scratch (vocation + level). `BuildSource` already exists and is
  extended rather than replaced.
- **Front-end** — equipment panel: one row per slot showing the worn item, its tier, upgrade level,
  rolled attributes and imbuements. Swapping an item is a catalog search filtered server-side by
  slot, vocation and level. Editing the *roll* is doc 42; this item swaps whole items only.
- **Front-end** — **item detail on hover**, wherever an item is named: the equipment rows here, and
  the boss drop tables doc 46 sprited. Base stats, vocation and level requirement, imbuement
  capacity — the catalog fields, not the rolled ones. Rolled attributes, tier and imbuements are
  already rendered as badges and stay badges; a tooltip that repeated them would move information
  rather than add it. Uses the `Tooltip` primitive and the `<Sprite>` doc 46 built, so the front-end
  half is assembly.
- **Front-end** — totals panel grouped by the registry's `group`, each stat showing the combined
  total, the per-source breakdown, and the delta against the loaded baseline — green up, red down,
  with the arrow pointing at the change, not at "better". Nothing on this screen decides what better
  means.
- **Front-end** — every edit debounces into one `POST /builds/evaluate` call. No stat arithmetic in
  `packages/web`; `planner-calculation.architecture.test.ts` already fails the build for it
  (non-negotiable 9). Formatting a percentage and picking a colour from a sign are the only
  permitted local operations.
- **Front-end** — save, rename and delete a build against doc 40's CRUD. The talent `BT1-` export
  and import survive unchanged and cover the talent half only, which the screen must say plainly.
- **Front-end** — the talent tree from doc 33 becomes a section of this screen rather than the whole
  of it, keeping its graph, colour scoring and node tooltips as built.
- **Back-end** — a catalog search endpoint for the swap picker: filter by slot, vocation and level,
  return base stats and imbuement capacity. `item` and `item_attr` are already seeded; this is a
  DAO read, not a new ingest. **The same read backs the hover tooltips**, which is why they live
  here rather than as their own item — a second endpoint serving item detail would be a weaker copy
  of this one. It needs a lookup by `game_key` alongside the filtered search, since a drop-table row
  has a name and nothing else.
- **Database** — none beyond doc 40.

### Technical References:
- `packages/web/src/app/root-layout.component.tsx:12` — the `/characters` link to remove; `:21` the
  Talents link to rename.
- `packages/web/src/features/character/pages/characters.page.tsx:6` — its own docblock already
  anticipates this: "the same panel can be embedded by a planner screen that already has the
  character loaded".
- `packages/web/src/features/character/components/character-state-panel.component.tsx` and
  `character-sync-button.component.tsx` — the two pieces that move; doc 18 shipped the sync button.
- `packages/web/src/features/planner/components/build-source.component.tsx` — the picker to extend.
- `packages/web/src/features/planner/planner-calculation.architecture.test.ts` — the guardrail that
  decides where the arithmetic may live.
- `packages/web/src/features/features-structure.architecture.test.ts` — the rule the renamed feature
  folder must satisfy.
- `item.slot` covers 1,688 items; filtering by vocation and level first cuts the swap picker to a few
  hundred per slot (doc 08's measured figures).
- `SnapshotTalentResponseDto` and `ImportBuildCodeUseCase` already exist for the talent half of
  loading.
- `character-snapshot.aggregate.ts:243-258` — **per-item base stats do not reach the browser today.**
  `addItemBaseContributions` sums them into the total vector under `StatSource.ITEM_BASE` and drops
  the per-piece attribution, by design. A tooltip cannot be built from what the character endpoint
  already sends.
- `packages/api/src/entry-point/http/dto/boss-catalog-response.dto.ts` — `BossLootResponseDto.itemKey`
  is "the raw display name the game ships — never joined to the item catalog". A drop-table row
  carries no item id, which is what forces the lookup by `game_key`.
- `packages/web/src/shared/ui/tooltip.tsx` and `sprite.component.tsx` — the two primitives the hover
  is assembled from; `boss-card.component.tsx` already uses both.

## Blockers:
- **Doc 33 is mid-flight on `feature/33-talent-planner-revamp` and its target picker is being cut.**
  Doc 33 designs an explicit hunt/boss target that scales element weights by measured resistance;
  that picker is removed from the screen for now, so tree scoring runs on flat element weights until
  a later item reinstates it. `objective-weighting.vo.ts` keeps `weightFor` — only the UI goes.
- **Deleting `/characters` deletes the only place snapshot state is visible.** Per the block-regression
  rule, every field `CharacterStatePanel` renders must appear somewhere on the Builds screen before
  the route is removed; `characters.page.integration.test.tsx` is the checklist.
- **No Playwright.** Doc 33 already flags this and it gets worse here: a slot picker, a debounced
  recompute and a deleted route are exactly what jsdom covers worst. Scaffolding `packages/web/e2e`
  remains an unmade decision from doc 10.
- **Totals are incomplete for stats whose combination rule doc 40 could not verify.** The screen has
  to show which totals are trusted and which are assumed additive, or it becomes the confidently
  wrong display that doc 10 and `explorations/07` both refused to ship.
