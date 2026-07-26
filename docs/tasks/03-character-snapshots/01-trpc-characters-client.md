# 01 — tRPC client for `characters.list`

**Roadmap:** [03](../../roadmap/03-character-snapshots.md) · **Scope:** back-end · **Depends on:** —

## Context
- Everything downstream (CLI, flattening, doc 04's capture hooks) starts from a parsed
  `characters.list` response. This slice is the only place the game API is spoken to — one client,
  fully testable against recorded fixtures, no tables touched.

## Technical details
- **Back-end** — tRPC client for `characters.list`, token from config, read-only (ground rule 6:
  never send anything to the game).
- **Back-end** — plain `fetch` against the tRPC endpoint; no tRPC library dependency. The batch
  envelope must be unwrapped — see the reference script for the exact shape.
- **Back-end** — `BAIAK_TOKEN` and the endpoint URL are read only through the `config` module,
  never `process.env` at a call site (non-negotiable 4). The token stays server-side.
- **Back-end** — Cloudflare 403s a default user agent; a browser UA header is required.
- **Back-end** — a 401 means the token expired; surface it as `UnauthorizedException` from
  `@nestjs/common` (non-negotiable 5), with a log line saying the token needs refreshing.
- **Back-end** — the parsed result carries tree ranks, equipment with tiers/attributes/imbuements,
  skills, level and volatile fields (`exp`, `gold`, `stamina`). Imbuements come back as
  `{id, tier, ms}` — **milliseconds of hunt time remaining**, decaying only while hunting.
- **Back-end** — `characters.list` does **not** report imbuement slot *capacity*; only `items.json`
  `imb.slots` does. An empty array means "none applied", never "none possible".

## Acceptance criteria
- [x] `(unit)` the request carries the browser UA header and the token from config — no
      `process.env` read at the call site
- [x] `(unit)` the tRPC batch envelope of a recorded `characters.list` response unwraps into one
      parsed character per entry
- [x] `(unit)` a parsed character carries level, skills, tree ranks, and equipment with tier,
      rarity attributes and imbuements as `{id, tier, ms}`
- [x] `(unit)` an equipment piece with an empty imbuement array parses as "none applied", not an
      error
- [x] `(unit)` a 401 response throws `UnauthorizedException` from `@nestjs/common`
- [x] `(unit)` no `console.*`; failures log through `new Logger(X.name)` with structured context
      (non-negotiable 6)

## References
- `.claude/skills/character-snapshot/scripts/fetch_characters.py` — the working reference
  implementation, including the tRPC batch envelope unwrap and the 401 handling.
- `wiki/09-api-trpc.md` — API surface; `characters.list` returns tree ranks, equipment with
  tiers/attributes/imbuements, skills, Helper config, rotation, prey, bestiary.
- `wiki/03-imbuements.md` — imbuement `ms` semantics.
- `docs/architecture-api.md` — where an outbound client lives.
- `docs/gotchas.md` — env vars through config only.

## Implement with
`/api-feature`, tests via `/api-test`
