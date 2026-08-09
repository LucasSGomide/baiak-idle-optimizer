# 24 — AI build suggestion: foundation

Sliced so the three independent inputs land first — the goal vocabulary (01), the hunt-level
analytics roll-up (02) and the model adapter (03) — then what we send (04), then what we do with
what comes back (05), then the screen (06). Task 05 ships no sections: docs 25–29 supply those, so
it lands the validation loop generic over a section-validator registry with a test double, which is
what makes the envelope genuinely additive rather than promised to be.

Model and effort are user-selectable, threaded through 01 (the enums), 03 (the allowlist and its
options endpoint), 05 (the request) and 06 (the pickers). That is safe because the feature runs on
the operator's own Claude subscription — the failure mode is exhausting session quota, not a bill —
so the guardrails around model choice exist for correctness, never for spend.

**Task 03 carries an unresolved credential question** and says so in its own first acceptance
criterion. It must be answered before that task is implemented.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-build-goal-and-vocation-goals.md) | `BuildGoal`, the `vocation_goal` table, and the goals endpoint | back-end | — | 0/9 | not-started |
| [02](02-hunt-level-capture-aggregation-dao.md) | Hunt-level capture aggregation DAO | back-end | — | 0/6 | not-started |
| [03](03-anthropic-adapter-and-model-options.md) | Anthropic adapter, credentials, and the model/effort options endpoint | back-end | — | 0/8 | not-started |
| [04](04-cache-ordered-prompt-assembly.md) | Cache-ordered prompt assembly, and what a suggestion costs | back-end | 01, 02, 03 | 0/7 | not-started |
| [05](05-response-envelope-and-validation-loop.md) | The response envelope, the validate-and-retry loop, and the suggest endpoint | back-end | 03, 04 | 0/9 | not-started |
| [06](06-build-suggestion-page.md) | The build suggestion page | front-end | 05 | 0/9 | not-started |
