# 03 — Per-hunt ranking of what to skip, keep and sell

**Depends on:** R11 · **Verdict:** viable, not yet spiked · **Estimate:** 3

**Verdict: viable, not yet spiked.** Every input exists; nothing has been built or measured. The last
of the loot docs still standing, and the one most likely to be absorbed by the roadmap outright.

## Context
- `lootSkip` currently holds 73 hand-curated entries. It was built by noticing junk, not by ranking
  anything, and it is one list for every hunt — the same list that skips `brass helmet` in Troll Cave
  skips it in a hunt where nothing better drops.
- The pouch has 38 slots. That is the real currency: an item is worth picking up only if it beats
  the item it displaces. So the ranking is **gold per pouch slot**, not gold.
- This mostly overlaps `docs/roadmap/11-hunt-selector.md`. It is written down so the overlap is
  visible, not because it deserves separate scheduling.

## Technical Details
- **Price source — solved.** `data/items.json` carries `value` for all **9,760** items, alongside
  `slot`, `vocs`, `level`, `atk`/`def`, `absorb` and imbuement slots. Cross-checked against the live
  tooltip: `terra mantle` → `value: 11000`, tooltip `Value 11.000`. Exact match, so the static file
  is authoritative and no session is needed to rank anything.
  - The observed match was on a `tier: 1` item showing base value, which suggests rarity tier does
    **not** scale sell value — worth confirming on a tier 3+ item before relying on it.
  - `market.showcaseGrouped` / `auction.list` remain the source for player prices, but only for the
    small minority of items worth listing.
- **Drop source** — `data/monsters.json` loot tables joined to `data/hunts.json` via `hunt_monster`.
  This is exactly the join `docs/roadmap/02-reference-data-ingest.md` builds.
- **Output** — per hunt, three lists: skip (never pick up), sell (default), keep by name (feed
  `noSellItems`). All three are applied by hand in the UI.
- **Stackables complicate the slot model.** `inventory` is `{name: count}` and `glooth amulet: 4`
  occupied one cell, so a stack is one slot regardless of count — which makes a cheap stackable with
  a high drop rate far better per slot than its unit price suggests. Confirm before ranking anything.

### Technical References
- `data/hunts.json`, `data/monsters.json`, `data/items.json`, `scripts/rank_hunts.py` — the existing
  ranking script is the natural place to extend.
- `state.shared.lootSkip` — the live list, readable via `characters.list`, and the baseline any
  ranking should be diffed against rather than replacing wholesale.
- `docs/roadmap/11-hunt-selector.md`, `docs/roadmap/02-reference-data-ingest.md`.

## Blockers
- Confirm whether a stack occupies one slot regardless of count.
- Confirm rarity tier does not scale an item's sell value.
- Decide whether this survives at all once doc 11 exists, or is folded into it.
