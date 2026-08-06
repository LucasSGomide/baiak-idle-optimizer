# 29 — AI build suggestion: imbuements

**Depends on:** 09, 24 · **Status:** not-started · **Estimate:** 6

## Context
- The last section of the AI build suggester: given the chosen gear, the hunt and the goal, propose
  which imbuements to apply to which slots and in what order.
- Imbuement slots are scarce and the choice is a spend, not a toggle — it costs materials and gold and
  is the decision players most often get wrong by copying someone whose hunt was different.
- The reasoning is a priority ordering under a budget, which is judgement over a ranked candidate set:
  doc 09 says what is legal and what each option is worth, the model says what to do first.
- It ships last because it is the only section blocked on both a seeding item and a planner.

## Technical Details:
- **Back-end** — an `imbuements` section on doc 24's envelope: per equipped item, which imbuement in
  which of its slots, at which tier, in priority order, with the rationale.
- **Back-end** — the prompt's stable prefix carries the imbuements each chosen item can accept — from
  `item.imb {slots, cats}` joined to doc 23's `(imbuement, tier) → effect` rows — with each option's
  effect and cost. The volatile suffix carries the target context, the goal and what is already
  imbued.
- **Back-end** — the model chooses from offered `(item, slot, imbuement, tier)` combinations only. A
  combination the item's `cats` do not permit, or that exceeds its `slots`, is rejected and fed back.
- **Back-end** — the ordering is the deliverable, not just the set. A player applies these one at a
  time, so "do this first" is the part that matters and the response is a ranked list.
- **Back-end** — **this section depends on doc 28's answer.** Imbuing the wrong weapon is worse than
  not imbuing at all, so a suggestion is only valid against a stated loadout, and must name which one.
- **Front-end** — an imbuements panel on doc 24's page: the priority list, the cost of each step, and
  the rationale.
- **Database** — none.
- **Dependencies** — none beyond docs 09 and 24.
- **Seeders** — none; imbuement rows come from doc 23.

### Technical References:
- `docs/roadmap/09-imbuement-planner.md` — the candidate generation and scoring this section consumes.
  Doc 08 notes the solver is shared: item and imbuement choice cannot be optimized independently and
  are two panels over one search.
- `docs/roadmap/23-seed-imbuements.md` — the `(imbuement, tier) → effect` rows, joinable to
  `item.imb.cats`.
- `items.json`: 713 items carry `imb {slots, cats}` — slot count and accepted categories.
- `packages/api/src/domain/value-object/imbuement-tier.enum.ts` — the tier ladder; distinct from the
  rarity tiers 0–5 in `docs/knowledge-base/wiki/01` and must not be conflated with them.
- Protection sources stack **multiplicatively** (`docs/knowledge-base/wiki/01`) — an absorb imbuement on top of an absorb
  item is not additive, and the prompt must say so.
- `docs/knowledge-base/wiki/03-imbuements.md` — the prose source behind doc 23.

## Open questions:
- **Grill this with `/roadmap-plan-item` before `/roadmap-task-breakdown`.**
- Whether this section should be allowed to argue back at doc 28's loadout — a weapon that is second
  best bare but best imbued is a real case, and answering it properly means one joint search rather
  than two ordered sections.
- Whether the priority ordering should assume an unlimited budget or take a stated one.

## Blockers:
- **Doc 23 must be seeded first.** Without `(imbuement, tier) → effect` rows there is nothing to
  choose between, and doc 09 does not exist.
- Doc 28's gear answer is an input; a suggestion against an unstated loadout is meaningless.
