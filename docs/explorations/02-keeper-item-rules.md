# 02 — Alert when an item with wanted rolled attributes lands in the pouch

**Depends on:** R14 · **Verdict:** viable, verified · **Estimate:** 6

**Verdict: viable, verified 2026-07-26.** The blocking unknown — whether rolled attributes of pouch
items are readable without sending anything — was resolved: they are, in the DOM. No frame is sent.

## Context
- The game lets you protect an item from selling **by name** (`noSellItems`) or by rarity tier
  (`protectTiers`, a paid unlock). It has no way to say *"keep a glooth spear only if it rolled
  weapon damage, critical chance and holy damage."* That rule engine does not exist in the game, at
  any price.
- So the pouch fills with 30-odd rolled items, auto-sell takes them on the server's schedule, and
  the one good roll goes with them. The only way to catch it today is to look at every item.
- This doc is the alert that says *which* item to look at. Moving it is still done by hand — see
  the rule boundary in [README](README.md).

## Technical Details
- **Source: the pouch grid DOM.** Every cell in `#panel-pouch .invgrid` carries `data-cmpitem`, a
  JSON blob:

  ```json
  {"name":"terra mantle","tier":1,"upLevel":0,"attrs":[{"id":22,"level":1}],
   "uid":20,"hash":"01KYFGB49S28T71GQ5T77AF5XZ"}
  ```

  Identical in shape to `state.equipment.<slot>` from `characters.list`, so **the attribute ids map
  onto the existing 32-entry table** in `docs/knowledge-base/wiki/01-tiers-raridade.md` with no new decoding work.
- **Not available over tRPC.** `state.shared.inventory` is `{name: count}` and lists stackables
  only. Verified live: 35 rolled gear items in the pouch, zero of them in `inventory`. Any design
  built on polling the API for pouch attributes is dead on arrival.
- **Reading the DOM sends nothing.** The client already rendered it; the userscript in
  `tools/socket-capture/` already runs in the page. This is the same posture as reading your screen.
- **Sibling `data-tiphtml`** holds the rendered tooltip — rarity label, type, level requirement,
  combat line, gold `Value`, and human-readable bonuses (`"Proteção earth +8%"`,
  `"Weapon Attack +1% (Lv.1)"`). Useful for display and for doc 03's pricing; **do not parse it for
  rules** — it is localized and presentational. `data-cmpitem` is the machine-readable one.
- **Rule format — undecided, deliberately.** Two candidates:

  | | Declarative match | Weighted score |
  |---|---|---|
  | Shape | `{item, requires:[attrId…], minTier}` | `sum(weight[attrId] * level) >= threshold` |
  | Catches rolls you didn't enumerate | no | yes |
  | Ranks two keepers against each other | no | yes |
  | Debuggable at a glance | yes | needs tuning |

  **The weighted version is the same model `docs/roadmap/14-attribute-effectiveness.md` exists to
  fit.** Inventing weights here would produce a second, weaker copy. Decide after the foundation —
  that is the main reason this doc is parked rather than scheduled.
- **Output** — alert only: sound plus a line naming the item, tier and matched attributes. You drag
  it to the backpack yourself; the backpack is the keep zone and selling never touches it.
- **`noSellItems` strategy** — the standing safety net, since an alert cannot help while you are
  away. Keep it deliberately **over-inclusive at name level**: protect every item name that can roll
  something you want. Junk rolls of that name survive too and fill the pouch faster, which trips the
  doc 01 alert, and you triage at leisure. Nothing valuable is destroyed while you sleep. Set by
  hand in the UI.

### Technical References
- `docs/knowledge-base/wiki/01-tiers-raridade.md#attribute-ids-for-reading-api--save-data` — the 32 attribute ids.
- `docs/knowledge-base/wiki/09-api-trpc.md` — `characters.list` shape; the equipment-vs-pouch asymmetry documented here
  is the correction to the assumption that `state.shared` covers the pouch.
- Observed pouch composition, 2026-07-26: 38/38 cells — 31 items at `tier: 0`, 4 at `tier: 1`, 3
  stackable cells with no `data-cmpitem`. Attribute ids seen: 1, 3, 21, 22.
- Selectors: `#panel-pouch .invgrid > .cell`, `dataset.cmpitem`, `dataset.tiphtml`. Cells with no
  `data-cmpitem` are stackables — skip them, do not treat as a parse failure.
- `docs/roadmap/08-gear-planner.md`, `docs/roadmap/14-attribute-effectiveness.md` — where the real
  attribute model belongs.

## Blockers
- **The DOM contract is undocumented and unversioned.** `data-cmpitem` survives minification because
  it is a data attribute, but nothing stops a redeploy from renaming it. A parse failure must be
  loud, never silent — a keeper alert that quietly stops firing is worse than no alert.
- Rule format decision, which depends on doc 14 existing.
- Bundle hashes change on deploy; re-derive rather than trusting the selectors above.

## Ruled out
Auto-moving matches to the backpack. It is one frame — `bagmove {hash, to:"backpack"}`, and the
`hash` is right there in `data-cmpitem` — and it is squarely the prohibited category. See the rule
boundary in [README](README.md).
