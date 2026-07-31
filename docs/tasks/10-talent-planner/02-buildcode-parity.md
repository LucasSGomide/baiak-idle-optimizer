# 02 — Build code encoder and parity gate

**Roadmap:** [10](../../roadmap/10-talent-planner.md) · **Scope:** back-end · **Depends on:** 01

## Context
- The planner is worthless if the code it emits cannot be pasted into the game. This slice ports
  `buildcode.py` to TypeScript and proves the port against a real exported code, byte for byte.
- It is the acceptance gate for the whole domain: node ordering, the cost model and the tree data
  all have to be right for the round-trip to hold. A passing parity test is what allows the Python
  to be retired.
- Encoding is exact, not approximate. One wrong node id, one node sorted out of order, and every
  digit after it shifts.

## Technical details
- **Back-end** — port `buildcode.py` to TypeScript with its selftest; it verifies against a real
  exported code and is the acceptance gate for the whole domain package.
- **Back-end** — code format is `BT1-<VOC><LEVEL>-<PAYLOAD>`. `VOC` is one of `K P S D M`; `LEVEL`
  is decimal digits or `F` for "all points unlocked"; `PAYLOAD` is one hex digit per node, nodes
  sorted **alphabetically by internal id**, trailing zeros stripped.
- **Back-end** — decoding is the inverse and must reject anything that does not match the format
  rather than returning a partial allocation.
- **Database** — none.
- **Dependencies** — none beyond docs 02, 03, 06.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` encoding sorts nodes alphabetically by internal id, emits one hex digit per node and
      strips trailing zeros
- [x] `(unit)` the known-good exported code `BT1-D147-0300103000100100004022004800003000003`
      round-trips byte-identically from its rank map
- [x] `(unit)` decoding that code returns exactly its twelve ranked nodes with their ranks
- [x] `(unit)` a level of `F` encodes and decodes as "all points unlocked"
- [x] `(unit)` a malformed code throws `BadRequestException` naming the expected format
      (non-negotiable #5)
- [x] `(unit)` a rank that does not fit in one hex digit is rejected rather than silently truncated

## References
- `.claude/skills/tibia-idle-build/scripts/buildcode.py` — 249 lines; payload order is node ids
  sorted **alphabetically**. Its `KNOWN_GOOD` constant is the fixture for the parity test.
- The known-good code is a **Druid** build, not a Knight one: `voc: "D"`, `level: 147`, ranks
  `d_nature 8, d_winterheart 3, d_ice 4, d_earth 3, d_mending 4, d_lifebloom 2, d_grove 1,
  d_bark 3, d_leech 2, d_spring 3, d_frostbite 1, d_crit 1`. It corresponds to
  `builds/ed-147-damage-heal-duo.md`.
- The parent roadmap doc describes this fixture as a Knight code; the script is the source of truth.
- `wiki/05-arvore-de-talentos.md` — the code format's prose reference.
- `docs/architecture-api.md`, `docs/naming.md`.
- Non-negotiable #5 — throw the built-in `@nestjs/common` exceptions.

## Implement with
`/api-feature`
