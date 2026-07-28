# 02 — One CaptureFrameReader class

**Roadmap:** [15](../../roadmap/15-capture-pipeline-decomposition.md) · **Scope:** back-end · **Depends on:** 01

## Context
- Three `*-frame.util.ts` files (~410 lines) split one job — turning an NDJSON line into typed
  readings — across three import sites, and `LoadCaptureUseCase.parse` re-assembles them by hand.
- Merging them is what lets `parse` shrink to a loop over one reader.

## Technical details
- **Back-end** — the three `*-frame.util.ts` files (`capture-frame.util.ts`,
  `combatlog-frame.util.ts`, `fx-frame.util.ts`, ~410 lines) merge into one reader class in
  `application/write`.
- **Back-end** — no port, no DI token, no `@Injectable()` — it is pure and has one caller.
  `application/storage/capture.storage.ts` → `infrastructure/storage/capture.local.storage.ts` is
  the existing port pattern and it exists because of real I/O; frame parsing is pure, so it gets no
  port.
- **Back-end** — the reader keeps the per-frame readings the loader needs: wave log params, the
  `joined` hunt id, combatlog entries, levelup log lines, and the five `fx` subtypes (cast, attack,
  yield, levelup, heal).
- **Back-end** — version inference stays behavioural: v1.2.0 still emits the
  `effect`/`projectile`/`hit`/`death` subtypes that v1.3.0's denylist drops, so seeing any of them
  dates the capture; no `fx` at all means undefined.
- **Back-end** — the three util test files merge with their sources; no behaviour change is in
  scope, so task 01's pinned counts must still hold.
- **Database** — none. No schema or migration changes.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` the reader turns a `log` frame carrying wave params into a wave reading, and a `log`
      frame without `w` into none
- [x] `(unit)` a `log` frame with `params.name`/`params.level` reads as a levelup log, not as a wave
      announcement
- [x] `(unit)` each of the five `fx` subtypes reads into its typed shape, and an unknown subtype
      reads into none
- [x] `(unit)` a line that is not usable JSON reads as undefined, and a blank line is not counted as
      skipped
- [x] `(unit)` a capture containing any of `effect`/`projectile`/`hit`/`death` infers v1.2.0; one
      with `fx` but none of them infers v1.3.0; one with no `fx` infers undefined
- [x] `(unit)` the reader is constructed directly by its caller — no DI token, no `@Injectable()`
      registration in `config/modules/capture.module.ts`
- [x] `(unit)` task 01's pinned counts for the reference capture are unchanged

## References
- `application/write/capture-frame.util.ts`, `combatlog-frame.util.ts`, `fx-frame.util.ts` — the
  three files being merged.
- `application/storage/capture.storage.ts` → `infrastructure/storage/capture.local.storage.ts` — the
  port pattern this deliberately does *not* follow.
- [docs/architecture-api.md](../../architecture-api.md) — what earns a port and a DI token.
- [docs/naming.md](../../naming.md) — file naming for the merged class.

## Implement with
`/api-feature`
