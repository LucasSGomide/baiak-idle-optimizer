# 04 — Cache-ordered prompt assembly, and what a suggestion costs

**Roadmap:** [24](../../roadmap/24-ai-build-suggestion-foundation.md) · **Scope:** back-end · **Depends on:** 01, 02, 03

## Context
- Everything the model is told, assembled in one place and in one order. The order is the whole
  point: prompt caching is a **prefix match**, so a single byte changed anywhere in the stable
  prefix invalidates everything after it — silently, with no error.
- So the layout is fixed: stable reference sections first (the vocation's talent tree, the hunt's
  monster profile, the item catalog slice), a `cache_control` breakpoint at the end of that prefix,
  then the volatile inputs (the chosen snapshot, hunt, goal) after it. Interpolating anything
  per-request into the prefix — a timestamp, a snapshot id, a request id — costs the whole cache.
- Quota, not money, is the scarce resource here: this runs on the operator's own subscription, so
  a cold cache means fewer suggestions before a 429, and cache reads bill at roughly a tenth. That
  is why the ordering discipline earns its own slice rather than being a detail of task 05.
- Uncertainty has to survive the trip. `TargetContext` carries `unverifiedFields`; a number the API
  is not sure about must reach the model **labelled** as unsure, or the model will reason on it as
  fact and the rationale will be confidently wrong.
- This is also where the item's cost question gets answered: a real prompt exists, so
  `countTokens` can say what one suggestion actually consumes.

## Technical details
- **Back-end** — prompt assembly ordered for caching: stable reference sections first, volatile
  inputs last, one `cache_control` breakpoint at the end of the stable prefix.
- **Back-end** — the stable prefix is a pure function of `(vocation, hunt)` and nothing else. No
  timestamps, no ids, no request-scoped values above the breakpoint.
- **Back-end** — anything serialised into the prefix is serialised deterministically; an unordered
  map or set iteration changes the bytes between runs and invalidates the cache.
- **Back-end** — the hunt's resistance profile, incoming damage mix, effective HP and expected
  fight duration go in verbatim from `target-context.vo.ts`, **including `unverifiedFields`**,
  rendered so the model can see which figures are uncertain.
- **Back-end** — combat analytics come from task 02's hunt-level roll-up, not from a single capture.
- **Back-end** — assembly is a domain/application concern with no knowledge of the SDK; it produces
  the blocks, task 03's adapter sends them.
- **Back-end** — a measurement path using task 03's `countTokens`, reporting prefix and suffix
  token counts separately.

## Acceptance criteria
- [ ] `(unit)` the stable prefix is byte-identical across two assemblies with the same
      `(vocation, hunt)` and different snapshot, goal, model and effort
- [ ] `(unit)` no timestamp, uuid or request-scoped id appears above the `cache_control` breakpoint
- [ ] `(unit)` serialisation of the prefix is deterministic — assembling twice from the same inputs
      in a fresh process yields identical bytes
- [ ] `(unit)` every field named in `unverifiedFields` is rendered as uncertain in the prompt text
- [ ] `(unit)` the volatile section carries the snapshot, hunt and goal, and the prefix carries
      none of them
- [ ] `(unit)` assembly imports no Drizzle schema and no SDK type (gotcha #3,
      `docs/architecture-api.md`)
- [ ] `(manual)` prefix and suffix token counts for a real vocation/hunt pair are measured and
      recorded here, and the prefix clears the 512-token minimum below which nothing caches

## References
- `packages/api/src/domain/value-object/target-context.vo.ts` — the resistance profile, damage mix,
  effective HP, expected duration, and `unverifiedFields`.
- Task 02 — the hunt-level roll-up this prompt reads.
- Task 03 — the adapter and its `countTokens` pass-through.
- Prompt caching is a prefix match; render order is `tools` → `system` → `messages`, and the
  minimum cacheable prefix on `claude-opus-5` is 512 tokens. Verify with
  `usage.cache_read_input_tokens` — a persistent zero across identical prefixes means a silent
  invalidator.
- `docs/gotchas.md` #3 (no Drizzle in domain), #4 (a use case never imports another use case).
- Non-negotiable #6 (`new Logger(X.name)`, structured context).

## Implement with
`/api-feature`
