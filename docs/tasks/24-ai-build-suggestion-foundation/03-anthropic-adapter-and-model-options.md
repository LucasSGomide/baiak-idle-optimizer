# 03 — Anthropic adapter, credentials, and the model/effort options endpoint

**Roadmap:** [24](../../roadmap/24-ai-build-suggestion-foundation.md) · **Scope:** back-end · **Depends on:** —

## Context
- The thinnest possible slice that can talk to the model: the adapter, the credential, a token
  count, and the list of models the UI is allowed to offer. It ships before any prompt exists so
  that the item's open cost question can be measured in task 04 rather than discovered after a
  screen is wired.
- **The credential is unresolved and must be settled before this task is implemented.** As of
  2026-08-08 this machine has no `ANTHROPIC_API_KEY`, no `ant` CLI, and no `~/.config/anthropic/`
  profile — the only directory the SDK's credential chain reads. Claude Code's own
  `~/.claude/.credentials.json` is not on that chain and a Nest process will not find it. The two
  outcomes shape this task differently: a static key read through `config`, or an OAuth profile
  resolved by a bare client (short-lived, refreshes, and absent on Lambda — which would make the
  feature local-only until a key exists).
- Cost is **not** a design constraint here. This runs on the operator's own Claude subscription, so
  the failure mode is exhausting session quota and getting a 429, never a surprise bill. That is
  why model and effort are safe to expose to the user at all.
- The allowlist therefore exists for correctness, not spend: not every model accepts `effort`
  (Haiku rejects it outright), so the API must publish which model offers which effort levels or
  the picker will offer combinations that 400.

## Technical details
- **Back-end** — an Anthropic adapter under `infrastructure/adapter/` over the official
  `@anthropic-ai/sdk`. No LangChain: the fixed JSON structure is `output_config.format` with a
  `json_schema`, which is the feature the wrapper would have been imported for.
- **Back-end** — model id, effort and the allowlist are read through the package's `config` module,
  never `process.env` at a call site (non-negotiable #4). Default model `claude-opus-5`, adaptive
  thinking, streaming off for the first cut.
- **Back-end** — the allowlist is **config, not a seeded table**: it tracks the SDK and the
  provider's releases, not our game knowledge, so a migration per model launch would be wrong.
- **Back-end** — a read endpoint publishing the allowed models and, per model, the effort levels it
  accepts. Shaped through an `entry-point/http/mapper/`.
- **Back-end** — a `countTokens` pass-through, so task 04 can measure a prompt without sending it.
- **Back-end** — 429 / quota exhaustion is surfaced as its own outcome, distinct from a transport
  failure, and the SDK's default retries are not left to burn against a limit that will not clear
  for hours. Throw the built-in `@nestjs/common` exception (non-negotiable #5).
- **Back-end** — an adapter `.mock.ts` so tasks 04 and 05 are testable without a network call.
- **Dependencies** — `@anthropic-ai/sdk`.

## Acceptance criteria
- [ ] `(manual)` the credential question is answered and recorded in this file before
      implementation starts — static key or OAuth profile, and whether the feature can deploy
- [ ] `(unit)` the adapter reads model, effort and allowlist through `config` and never touches
      `process.env` at a call site (non-negotiable #4)
- [ ] `(unit)` a request naming a model outside the allowlist is rejected before any call is made
- [ ] `(unit)` a request pairing a model with an effort level it does not accept is rejected
- [ ] `(unit)` a 429 surfaces as a distinct quota-exhausted outcome, not as a generic failure, and
      is not retried into the same limit
- [ ] `(unit)` a transport failure surfaces as a built-in Nest exception (non-negotiable #5)
- [ ] `(integration)` the options endpoint returns each allowed model with its accepted effort
      levels
- [ ] `(manual)` a token count for a fixed sample prompt is obtained against the default model and
      recorded, establishing the baseline task 04 measures against

## References
- `packages/api/src/infrastructure/adapter/baiak-game.http.adapter.ts` — the adapter shape and its
  colocated `.mock.ts` / `.test.ts` convention here.
- `packages/api/src/config/environment.config.ts` — the only place env vars are read, and the
  handling of `BAIAK_TOKEN`: the existing precedent for a secret here, and the only one so far.
- Doc 06 as-built: response shaping goes through an `entry-point/http/mapper/`.
- `docs/gotchas.md` #2 (`enumName`) — `AiModel` / `AiEffort` are defined in task 01.
- Non-negotiable #4 (env only through `config`), #5 (built-in Nest exceptions), #6
  (`new Logger(X.name)`, structured context).
- `docs/gotchas.md` #1 — the Lambda handler points at built Nest output; relevant if the credential
  turns out to be a profile on disk.

## Implement with
`/api-feature`
