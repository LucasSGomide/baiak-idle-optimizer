# 04 — Item and monster sprites from the game's asset endpoint

**Depends on:** R02 · **Estimate:** 3 · **Verdict:** viable, not yet spiked

## Context
- Every screen names things in text. A loot table, a gear list and a hunt's spawn pool all read as
  walls of item names, and the game itself shows a picture.
- The game serves sprites at `/api/things/<kind>/<id>.png`. What `kind` and `id` are is written down
  nowhere and is the whole question — this doc exists to answer it before anything is committed to.

## Technical Details:
- **Spike** — resolve `<kind>` and `<id>` against a live session. Monsters plausibly key on
  `look_type`; items have no numeric id anywhere in `data/items.json` and that is the harder half.
- **Spike** — establish whether the endpoint needs the `Authorization: Bearer` token or is public.
  Public changes the whole design: the browser can request it directly.
- **Decision taken** — **reference the URL, download nothing.** No image folder, no binaries in git.
  The sprite is a URL on the read model and the browser fetches it.
- **Back-end** — if the spike lands, the sprite URL is derived where the read model is built, from
  columns that already exist. No new table, no new column unless the spike proves the id is not
  derivable.
- **Front-end** — a shared sprite component with a text fallback. `color` + `abbr` on every item is
  already a working fallback, so a missing or broken sprite degrades rather than blanks.
- **Database** — none expected. `monster.look_type` and `monster.look_type_ex` already exist;
  `item.game_key` is the item's display name.
- **Dependencies** — none.
- **Seeders** — none.

### Technical References:
- `wiki/09-api-trpc.md:24` — the single line documenting `/api/things/<kind>/<id>.png`, recorded as
  outside tRPC alongside `/api/telemetry`.
- `packages/api/src/config/database/schemas/monster.schema.ts:39-40` — `look_type` and
  `look_type_ex`, already ingested by roadmap 02.
- `packages/api/src/config/database/schemas/item.schema.ts:28,84` — `game_key` is the display name
  and the natural key; there is no numeric item id in the schema.
- `data/items.json` — 9,760 items, every one carrying exactly `value`, `color`, `abbr` and optional
  stat keys. No sprite, no id.
- `data/monsters.json` — 276 monsters, all 276 with a `lookType` between 12 and 1903.
- `wiki/09-api-trpc.md` — auth is `Authorization: Bearer <token>` from
  `localStorage['baiak-idle-token']`, and login is Cloudflare Turnstile-gated, so a token is copied
  from a real browser session by hand.
- `docs/explorations/README.md` — the read-only boundary. Fetching an image the game already serves
  to your own browser is on the safe side of it; nothing here originates a frame.

## Blockers:
- **The item id is unknown.** `data/items.json` keys items by display name and carries no id, so
  there is no candidate to try against `<id>` the way `look_type` is a candidate for monsters. If
  the endpoint wants a numeric item id, that id is not in this repo and the spike has to find where
  the game gets it.
- **Hotlinking the game's asset endpoint makes every screen depend on the game being up**, and puts
  a request per rendered item on someone else's server. This is the cost of the download-nothing
  decision and should be sized during the spike, not after.
- `look_type_ex` exists alongside `look_type` and nothing records what distinguishes them
  (`monster.schema.ts:39-40`). A monster with both may need the second one to render correctly.

## Findings
Not yet spiked — the sections above record what the repo establishes, not what a live session
confirmed.

Established from the repo: the endpoint is documented in exactly one place (`wiki/09-api-trpc.md:24`)
and has never been called from this codebase. Monsters are the tractable half — all 276 carry a
`lookType`, already ingested to `monster.look_type`. Items are not: 9,760 entries keyed by display
name, carrying only `value`, `color` and a two-letter `abbr`, which is how the game renders them —
as a coloured box with initials, not a sprite. So "items have images" is itself unverified; the
game may simply not have item sprites, in which case the fallback *is* the design and this doc
closes as `ruled out` for items and `viable` for monsters alone.

The original idea was to download images into a new folder. That was dropped during planning in
favour of referencing the URL: 9,760 potential binaries in a repo that is markdown and code today
is a cost with no matching payoff while the mapping is still a guess.
