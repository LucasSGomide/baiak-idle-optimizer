# 15 — Capture pipeline decomposition

Tasks for [roadmap 15](../../roadmap/15-capture-pipeline-decomposition.md).

Task 01 is the safety net the roadmap item's blockers demand — nothing else starts until the
533-line use case has unit coverage. 02–04 move one rule each out of `application/write` and into
`domain/`; 05 lets the aggregate absorb attribution; 06 and 07 make both repositories
aggregate-shaped; 08 makes the standard mechanical.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-characterisation-tests.md) | Characterisation tests for the load pipeline | back-end | — | 7/7 | done |
| [02](02-capture-frame-reader.md) | One CaptureFrameReader class | back-end | 01 | 7/7 | done |
| [03](03-roster-domain-class.md) | Roster domain class and MemberResolution value object | back-end | 01 | 7/7 | done |
| [04](04-capture-segment-and-wave-invariants.md) | Capture.segment() and wave invariants | back-end | 01 | 7/7 | done |
| [05](05-capture-absorbs-attribution.md) | Capture absorbs attribution, the use case orchestrates | back-end | 02, 03, 04 | 8/8 | done |
| [06](06-capture-repository-takes-the-aggregate.md) | CaptureRepository takes the aggregate only | back-end | 05 | 8/8 | done |
| [07](07-character-snapshot-flattening.md) | CharacterSnapshot flattening and a save-only repository | back-end | 01 | 7/7 | done |
| [08](08-enforce-repository-dao-standard.md) | Enforce the repository / DAO standard | back-end | 06, 07 | 6/6 | done |
