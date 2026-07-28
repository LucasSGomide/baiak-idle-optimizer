# 15 — Capture pipeline decomposition

**Depends on:** — · **Status:** built · **Estimate:** 11

## Context
- `load-capture.use-case.ts` is 533 lines and does everything: parse, segment, resolve the roster,
  attribute events, persist. The seven `application/write` util and service files are its overflow,
  not a separate problem.
- The rules it holds are invisible to `domain/`, so nothing enforces them. Every later roadmap item
  that touches ingestion adds to the same file.
- The repositories are the other half of the same problem: they expose row-writers keyed by
  surrogate ids, so the use case has to carry wave indexes, character ids and `Attributed*Type`
  shapes that belong inside the aggregate. DAOs already do their job — reads return read models.

## Technical Details:
- **Back-end** — `member-resolution.util.ts` (241 lines) becomes a `Roster` domain class owning slot
  resolution, enforcing one character per vocation.
- **Back-end** — `wave-segmentation.util.ts` becomes `Capture.segment()`; `Capture.create` then
  rejects overlapping or non-monotonic waves, which nothing checks today.
- **Back-end** — `stat-flattening.service.ts` (177 lines) becomes `CharacterSnapshot` behaviour; drop
  its `@Injectable()` registration from `config/modules/character.module.ts`.
- **Back-end** — `snapshot-linking.service.ts` stays in `application/write`: it spans two aggregates
  and has no home in `domain/`.
- **Back-end** — the three `*-frame.util.ts` files (~410 lines) merge into one reader class in
  `application/write`. No port, no DI token — it is pure and has one caller.
- **Back-end** — what remains of `LoadCaptureUseCase.execute` orchestrates named steps only; the
  private `parse`/`attribute`/`attributeFx`/`resolveMembers` methods go.
- **Back-end** — `CombatEvent` stays deliberately dumb; its "the game is the authority" comment is a
  decision, not an oversight. Do not add invariants to it.
- **Back-end** — `CaptureRepository` collapses to `save(capture)` and
  `findBySha256(): Capture | undefined`. The five surrogate-id row-writers — `findIdBySha256`,
  `saveCombatEvents`, `saveMembers`, `linkSnapshots`, `saveFxEvents` — go, along with the
  `Attributed*Type` shapes they forced the use case to hold. A repository's whole API is the
  aggregate.
- **Back-end** — `CharacterSnapshotRepository.replaceStats(snapshotId, stats)` folds into
  `save(snapshot)` once flattening is `CharacterSnapshot` behaviour. DAOs stay read-only and keep
  returning `*ReadModel`s — a DAO never returns an aggregate, which is the entire point of the
  split.
- **Database** — none. No schema or migration changes.
- **Seeders** — none.

### Technical References:
- `application/write/load-capture.use-case.ts:96-533` — the class; `execute` 72 lines, `parse` 103,
  `attribute` 78, `attributeFx` 110, `resolveMembers` 57.
- `docs/architecture-api.md` — "one use case per file, one public method" is satisfied literally and
  violated in spirit; the file is the counter-example to cite when the rule is next quoted.
- `memory: party-unique-vocations` — one character per vocation per party is why attribution by
  `voc` alone works. That is the invariant `Roster` should carry.
- `domain/aggregate/capture.aggregate.ts` already validates sha256 shape and `endedAt >= startedAt`,
  and has `waveAt()` — the domain is not empty, it is missing the ingestion rules specifically.
- Anemic-vs-rich guidance: encapsulation is the payoff, not getters —
  https://milanjovanovic.tech/blog/refactoring-from-an-anemic-domain-model-to-a-rich-domain-model
- `application/storage/capture.storage.ts` → `infrastructure/storage/capture.local.storage.ts` is the
  existing port pattern. It exists because of real I/O; frame parsing is pure, so it gets no port.

## Blockers:
- `load-capture.use-case.ts` has no unit test file — only the integration tier covers it. Behaviour
  parity across a 533-line rewrite rests on `infrastructure/dao/capture.drizzle.dao.integration.mock.ts`
  and the reference captures in `measurements/`. Characterisation tests come before the first move.
- `member-resolution.util.ts:19` `CO_TIMED_WINDOW_MS = 50` was tuned against measured captures
  (1894/0 and 2056/0 clean votes). Moving the voting into `Roster` must reproduce those counts
  exactly, or the tuning is silently lost.
- `member-resolution.util.ts:8` `MemberResolution` is a twin of a Postgres enum (gotcha #3). Moving
  it into `domain/` means it becomes a `value-object/*.enum.ts` with an `enumName` — check it is not
  already exposed through the OpenAPI surface before renaming anything.
