# 02 — Alert when an item with wanted rolled attributes lands in the pouch

**Ditched:** 2026-08-08 · **Estimate:** 6

## Idea
Read `data-cmpitem` off every `#panel-pouch .invgrid > .cell` — `{name, tier, upLevel, attrs, uid,
hash}`, the same shape as `state.equipment.<slot>` — and alert when a rolled item matches a wanted
attribute rule the game itself cannot express. `noSellItems` protects by name only; `protectTiers` is
a paid unlock; neither can say *"keep a glooth spear only if it rolled crit and holy"*.

## Why not
- Same reason as ditched doc 01, only worse: the alert needs you at the machine *and* fast.
- The payload is *"go look at cell 17 before the timer runs out"*. The window is one auto-sell
  cooldown wide, so missing it is the default outcome.
- **The over-inclusive `noSellItems` list makes the alert redundant.** Protecting every name that can
  roll something wanted keeps the good roll safe unattended. Triage then happens at leisure, which is
  what the rule engine was for.
- **It required a permanent live userscript against an unversioned DOM contract.** Rolled attributes
  are absent from tRPC entirely — 35 rolled gear items in the pouch, zero in `state.shared.inventory`
  (explorations README, verified reference 2026-07-26) — so the only source is the page. The doc's own
  blocker stands: nothing stops a redeploy renaming `data-cmpitem`, and a keeper alert that silently
  stops firing is worse than none.
- **The valuable half is already owned by the roadmap.** Ranking a roll is the model in
  `docs/roadmap/14-attribute-effectiveness.md` and `docs/roadmap/08-gear-planner.md`. Weights invented
  for an alert would be a second, weaker copy.

Attribute ids stay documented in
[docs/knowledge-base/wiki/01-tiers-raridade.md](../knowledge-base/wiki/01-tiers-raridade.md#attribute-ids-for-reading-api--save-data);
the pouch-vs-equipment asymmetry stays in
[docs/knowledge-base/wiki/09-api-trpc.md](../knowledge-base/wiki/09-api-trpc.md). Auto-moving matches
with `bagmove {hash, to:"backpack"}` was already ruled out by the folder's rule boundary and stays
ruled out.
