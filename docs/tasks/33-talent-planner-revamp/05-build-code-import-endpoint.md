# 05 — Build code import endpoint

**Roadmap:** [33](../../roadmap/33-talent-planner-revamp.md) · **Scope:** back-end · **Depends on:** —

## Context

- Export already emits a `BT1-` code and `BuildCode.parse` already decodes one, but **nothing
  exposes decoding** — so a build can leave the app and never come back. This closes that loop.
- Independent of every other task in this folder: the domain work is done, this is a controller, a
  DTO and a thin use case. It can ship first and unblocks task 08 whenever it lands.
- There is no `saved_build` table and there will not be one: the `BT1-` code **is** the save format.

## Technical details

- **Back-end** — an import endpoint taking a `BT1-` string alone. The code carries the vocation
  letter and the level, so it needs no path parameter; `BuildCode.parse` + `toAllocation` already do
  the work and already reject an over-max digit rather than clamping it.
- **Back-end** — the response is the decoded vocation, level and ranks, in the same rank shape the
  evaluation and ladder endpoints already accept, so the client can hand it straight back.
- **Back-end** — the level field may be `F`, meaning "all points unlocked"; only the tree knows what
  that costs, so the budget comes from `TalentTree.budgetForLevel` rather than being invented at the
  edge.
- **Back-end** — a malformed code is a 400 that names `BUILD_CODE_FORMAT`, not a bare parse error.
  Throw the built-in `@nestjs/common` exception (non-negotiable 5).
- **Database** — none. No `saved_build` table: the `BT1-` code is the save format.

## Acceptance criteria

- [ ] `(integration)` a code produced by `POST trees/:vocation/evaluation` round-trips through import
      to the same vocation, level and ranks
- [ ] `(integration)` the endpoint takes the code alone — no vocation path parameter — and returns
      the vocation and level decoded from it
- [ ] `(integration)` a payload digit above a node's `maxRank` is a 400, rejected rather than clamped
- [ ] `(integration)` a code with a bad prefix, an unknown vocation letter or a payload of the wrong
      length is a 400 whose message names the expected format
- [ ] `(integration)` a code whose level field is `F` decodes to the full-unlock budget for that
      vocation's tree, not to a literal level
- [ ] `(unit)` the use case maps `BuildCode` to its read model without the controller reaching into
      the value object

## References

- `packages/api/src/domain/value-object/build-code.vo.ts:45` — `parse`, and `toAllocation` at :103,
  which rejects an over-max digit rather than clamping. `BUILD_CODE_FORMAT` at :29 is the message to
  quote on a malformed code.
- `packages/api/src/domain/value-object/talent-tree.vo.ts` — `FULL_UNLOCK_LEVEL` and
  `budgetForLevel`; the `F` case belongs to the tree.
- `packages/api/src/domain/value-object/build-code.vo.test.ts` — the existing round-trip coverage;
  extend rather than restate it.
- `packages/api/src/entry-point/http/controller/talent.controller.ts` — the controller to extend, and
  the `@ApiBody` value-import comment (gotcha #1).
- `packages/api/src/entry-point/http/mapper/talent.mapper.ts` — `toTalentRanks`, the rank shape the
  other endpoints accept and this one should return.
- Non-negotiable 5 — no custom error hierarchy; throw `BadRequestException` from any layer.
- `docs/architecture-api.md`, `docs/naming.md`.

## Implement with

`/api-feature`
