# 02 — Monster sprites on the boss card

**Roadmap:** [46](../../roadmap/46-sprite-images.md) · **Scope:** front-end · **Depends on:** 01

## Context
- The boss grid is 96 cards, each a name and a stat block. It is the screen the sprite changes most,
  and the one with no coverage risk: all 96 `bossKey`s and all 4 distinct summon keys resolve
  against the manifest's `monsters` map.
- This slice and 03 are independent — both depend only on 01, neither on each other. This is the
  safe half; 03 carries the one real unknown.
- The join key is already on the wire. `BossResponseDto.gameKey` and
  `BossSummonResponseDto.gameKey` ship on the generated client today, so nothing here touches the
  API, the DTOs or codegen.

## Technical details
- **Front-end** — `boss-card.component.tsx:43` renders `<h2>{boss.name}</h2>`. The sprite goes
  beside it, keyed on `boss.gameKey` — **not** `boss.name`. The manifest key is
  `grand_master_oberon`; the display name is `Grand Master Oberon`.
- **Front-end** — `boss-card.component.tsx:115` renders `<li key={summon.monsterId}>{summon.name}</li>`.
  Same treatment, keyed on `summon.gameKey`.
- **Front-end** — the sprite is additive. The name stays exactly as it renders today at both sites;
  nothing is replaced by an image.
- **Front-end** — a name absent from the manifest renders no image, and the slot keeps its size so
  the card grid does not reflow. This is inherited from `<Sprite>`, not re-implemented here.
- **Front-end** — monsters are 64×64. The card heading and the summon list are both denser than
  that, so this slice decides the rendered size and states it in the component's props rather than
  overriding with a class at each call site.
- **Front-end** — `boss.loot` on the same component is an **item** call site and belongs to 03. Do
  not wire it here; the two slices touching one file is intentional and they do not overlap.
- **Front-end** — `context-picker.component.tsx:145` also names monsters, in `<SelectItem>`s. It is
  deliberately **out of scope** — the roadmap item did not name it, and a dropdown option is a poor
  sprite host. Excluded on purpose, not overlooked.
- **Front-end** — every rendered sprite is a request to the game's host. Accepted: sprites carry
  `cache-control: public, max-age=21600`, so the grid is 96 requests once and none thereafter.

## Acceptance criteria
- [ ] `(unit)` a boss card renders a monster sprite resolved from `boss.gameKey`, not from `boss.name`
- [ ] `(unit)` each summon in the list renders a monster sprite resolved from its `gameKey`
- [ ] `(unit)` the boss name and every summon name still render as text alongside their sprites
- [ ] `(unit)` a boss whose `gameKey` is absent from the manifest renders the card with its name and no sprite
- [ ] `(unit)` a boss with an empty `summons` array renders no summon sprites and no empty summon list
- [ ] `(integration)` the boss grid page renders sprites for its cards against an MSW-served manifest, issuing one manifest request for the whole grid
- [ ] `(unit)` `boss.loot` renders unchanged — no item sprite is introduced by this task

## References
- `packages/web/src/features/boss/components/boss-card.component.tsx:43` (boss name), `:115`
  (summon list).
- `packages/web/src/api/generated/model/bossResponseDto.ts` — `gameKey` alongside `name`;
  `bossSummonResponseDto.ts` — the same pair per summon.
- `packages/web/src/features/boss/types/boss.type.ts` — components render from props and may not
  import the generated client; the contract is aliased here.
- `packages/web/src/features/boss/mocks/boss.mock.ts` — the fixture the card tests build on.
- All 96 `bossKey`s in `data/bosses.json` and all 4 distinct `summons` resolve against the
  manifest's `monsters` map. Verified 2026-08-04.
- `docs/architecture-web.md` — cross-feature imports are restricted by oxlint; `<Sprite>` is reached
  through `shared/ui`, never through another feature.
- `docs/naming.md` — the file-suffix list is closed (non-negotiable 8).

## Implement with
`/web-feature`
