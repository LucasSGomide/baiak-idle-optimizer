# 05 — The response envelope, the validate-and-retry loop, and the suggest endpoint

**Roadmap:** [24](../../roadmap/24-ai-build-suggestion-foundation.md) · **Scope:** back-end · **Depends on:** 03, 04

## Context
- The split this whole item rests on: **the model picks, deterministic code validates.** Nothing
  reaches the screen that the API has not proved. An LLM cannot be trusted with a legal talent
  allocation, a build code, or an item that exists.
- The envelope must be **section-additive from day one**. Sections are independently-present,
  independently-validated keys, each carrying its own `rationale`. A section absent from the
  response is not an error; a section present and invalid is. If the talents section forces the
  rotation section to reshape the envelope, every one of docs 25–29 becomes a breaking change to
  the prompt and the front-end at once.
- This slice ships **no sections** — docs 25–29 supply those. What it ships is the loop made
  generic over a registry of section validators, plus a test double, because that is what makes the
  envelope actually additive rather than merely promised to be.
- A rejection is fed back as a repair instruction naming the violations, bounded by a retry cap.
  Exhausting the cap returns the sections that did validate — a partial answer, not a failure.
- Two decisions the roadmap left open are made here: the retry cap, and whether a rejected section
  is retried alone or the whole call re-run. One call returns every section because the sections
  genuinely interact, so a rejected section is repaired **in place within the same conversation**
  rather than as an isolated second call — otherwise the repaired section is reasoned without the
  others it was supposed to cohere with.
- `stop_reason: "refusal"` is a real path, not an exception: the API returns HTTP 200 with empty
  content. Code that reads the first content block breaks on it.

## Technical details
- **Back-end** — a section absent from the response is **not** an error; a section present and
  invalid **is**. That asymmetry is the envelope's contract.
- **Back-end** — the envelope: one optional key per section, each with its own `rationale`, sent as
  `output_config.format` with a `json_schema`. Every object needs `additionalProperties: false`;
  the schema language has no recursion and no numeric ranges, so the schema guarantees *shape* only
  and legality remains the validator's job.
- **Back-end** — a validate-and-retry loop generic over a registry of section validators, empty in
  this slice, with a test double standing in for a section.
- **Back-end** — rejections are fed back as a repair instruction naming the violations, in the same
  conversation, bounded by a retry cap read through `config` (non-negotiable #4).
- **Back-end** — exhausting the cap returns the sections that validated, not a failure.
- **Back-end** — `stop_reason: "refusal"` is handled before reading content and returns the same
  partial-result shape rather than throwing.
- **Back-end** — a use case and a controller taking `(snapshot, hunt, goal, model?, effort?)`,
  defaulting model and effort to the config values when absent. The use case imports no other use
  case (gotcha #4). No suggestion is persisted — it is derived and reproducible from its inputs.
- **Back-end** — response shaping through an `entry-point/http/mapper/`, not a static DTO factory.

## Acceptance criteria
- [ ] `(unit)` a response carrying no sections at all is a success, not an error
- [ ] `(unit)` a section that fails its registered validator triggers a retry whose repair
      instruction names the specific violations
- [ ] `(unit)` exhausting the retry cap returns the sections that validated and omits the ones that
      did not
- [ ] `(unit)` a section with no registered validator is passed through, so docs 25–29 add a
      section without editing the loop
- [ ] `(unit)` `stop_reason: "refusal"` returns the partial-result shape and never indexes into
      empty content
- [ ] `(unit)` a quota-exhausted outcome from task 03 surfaces distinctly and is not retried
- [ ] `(unit)` the request's `model` and `effort` default to the config values when absent, and are
      passed through when present
- [ ] `(integration)` the endpoint returns a suggestion for a real `(snapshot, hunt, goal)` against
      the mock adapter, with no row written to any table
- [ ] `(unit)` the use case imports no other use case (gotcha #4)

## References
- Task 03 — the adapter, the allowlist, the quota-exhausted outcome, and its `.mock.ts`.
- Task 04 — prompt assembly; this task sends what that one builds.
- Task 01 — `BuildGoal`, `AiModel`, `AiEffort` and their `enumName`s (gotcha #2).
- Structured outputs use `output_config.format` with a `json_schema`, not the deprecated top-level
  `output_format`. Supported on `claude-opus-5`. Incompatible with citations.
- Doc 06 as-built: response shaping goes through an `entry-point/http/mapper/` — doc 17 flagged two
  static DTO factories as drift and nothing should add a third.
- `docs/gotchas.md` #2 (`enumName`), #4 (no use case imports another).
- Non-negotiable #4 (env only through `config`), #5 (built-in Nest exceptions), #6
  (`new Logger(X.name)`), #9 (the front-end computes nothing — validation belongs here).

## Implement with
`/api-feature`
