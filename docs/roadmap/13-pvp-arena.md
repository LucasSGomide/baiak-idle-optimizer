# 13 — PVP / arena support

**Depends on:** 04, 06 · **Status:** parked · **Estimate:** 3

## Context
- PVP is a third optimization context with completely different inputs: the target is another
  player, not a monster with a known resistance table. Nothing about it has been investigated — no
  arena endpoint has been called, no arena fight has been captured, and it is unknown whether arena
  combat even flows through the socket the capture tool wraps. This doc exists to hold the scope and
  the blockers honestly rather than to be built next.

## Technical Details:
- **Back-end** — call `arena.me`, `arena.history` and `arena.leaderboard` and document the response
  shapes in `docs/knowledge-base/wiki/09`, the way the hunt API was documented.
- **Back-end** — determine whether arena combat emits `combatlog` / `fx` on the same Colyseus room,
  or a separate one the userscript does not currently see.
- **Back-end** — opponent modelling: build a `TargetContext` from an opponent's vocation, level and
  visible equipment instead of a monster resistance row.
- **Back-end** — PVP objective functions differ from PVE: burst and effective HP matter, sustained
  DPS over a long fight does not.
- **Database** — `arena_match(character_id, opponent_name, opponent_vocation, opponent_level,
  result, at)` seeded from `arena.history`.
- **Database** — `capture.kind = arena` from doc 12's enum extension.
- **Front-end** — PVP planner surface composing docs 07–10 with `context.kind = pvp`, only once
  measured data exists.
- **Dependencies** — none beyond docs 04 and 06.
- **Seeders** — none.

### Technical References:
- Postman collection group `02 — Boss & arena` already contains `arena.me`, `arena.history` and
  `arena.leaderboard` (the last is unauthenticated).
- `docs/knowledge-base/wiki/09-api-trpc.md` lists `arena` with `me`, `history`, `leaderboard` and no mutations.
- The `features` frame reports `arena: true`, `multiplayer: true`, `guild_war: false`.
- `docs/knowledge-base/wiki/03-imbuements.md`: imbuement duration **pauses in the arena** — strong evidence the arena is
  a distinct mode with its own session handling.
- Read-only ground rule 6 applies unchanged: no mutations, no arena actions issued by tooling.
- Any opponent data belongs to other players; keep it to what the API already exposes publicly.
- Without captures there is no feedback loop, so every PVP recommendation would be theorycraft —
  the opposite of this project's premise.

## Blockers:
- **No arena data of any kind exists.** All three endpoints are uncalled.
- Unknown whether arena combat is observable by the socket capture at all.
- No opponent resistance/mitigation model exists; monster resistance tables do not transfer.
- Should stay unstarted until PVE (docs 05–11) is delivering value.
