# 46 — Item and monster sprites on every screen that names one

**Depends on:** 02, 16, 37 · **Status:** not-started · **Estimate:** 3

## Context
- Every screen names things in text. The boss grid, the equipment list and the capture report's
  per-monster rows all read as walls of names, and the game itself shows a picture.
- Exploration 04 left two unknowns — what `<kind>` and `<id>` are, and whether the endpoint needs a
  token. Both were resolved on 2026-08-04 against the live game: there is no id to derive and no
  token to send. `/api/things/manifest.json` is public and keyed by display name, which is exactly
  how `item.game_key`, `data/monsters.json` and `bosses.json`'s `bossKey` are keyed.

## Technical Details:
- **Decision taken** — **reference the URL, download nothing.** No image folder, no binaries in git.
- **Front-end** — a `useSpriteManifest` query hook fetches `/api/things/manifest.json` from the game
  host once per session. `cache-control: public, max-age=21600` means the browser serves it from
  cache for 6h; no revalidation logic to write.
- **Front-end** — one `<Sprite>` component covers both shapes: items are a single 32×32 PNG, so an
  `<img>`; monsters are a spritesheet, so a 64×64 div with `background-position` at frame 0 of the
  south-facing row, `image-rendering: pixelated`.
- **Front-end** — the 100 monsters carrying a `_mask.png` render untinted. The tint colours are
  `{head, body, legs, feet}` supplied from live creature state, and exist nowhere in this repo.
- **Front-end** — a name missing from the manifest renders no image at all. The name is already on
  screen at every call site, so the sprite is purely additive; the slot is reserved so rows do not
  jump. No `color`/`abbr` badge — that would need both fields on the equipment read model.
- **Front-end** — call sites wired: `boss-card.component.tsx:43` (boss, via `gameKey`), `:115`
  (summons, via `gameKey`), `:122` (`boss.loot`, via `itemKey`), and
  `character-state-panel.component.tsx:159` (equipped items, via `itemGameKey`). The capture report
  is **not** a call site — `report-segment.component.tsx` renders `ReportCharacter` rows, which are
  party members, not monsters.
- **Front-end** — `spriteBaseUrl` joins `apiUrl` in `config/environment.config.ts`, read from
  `VITE_SPRITE_BASE_URL` (non-negotiable 4). `.env.example` gains the entry.
- **Back-end** — none. No endpoint, no DTO, no codegen run.
- **Database** — none. No column, no migration.
- **Dependencies, Seeders** — none.

### Technical References:
- `https://baiakidle.com/api/things/manifest.json` — 200 with no `Authorization` header. Five keys:
  `monsters` (369), `items` (1380), `floor`, `effects`, `missiles`.
- The manifest reflects any `Origin` back in `access-control-allow-origin`, so the browser can fetch
  it cross-origin directly. Verified 2026-08-04 with `Origin: http://localhost:5173`.
- `items` maps name → path, e.g. `"bow" → object/3350.png?v=4`. All 1380 keys are a subset of
  `data/items.json`'s 9,760 — exact match, no normalisation.
- `monsters` maps name → `{file, frameW, frameH, directions, frames, walkStart, durations, mask?}`,
  e.g. `"troll" → outfit/15.png?v=4`. All 276 in `data/monsters.json` are covered.
- All 96 `bossKey`s in `data/bosses.json` and all 4 distinct `summons` resolve against `monsters`.
- Sheet layout is frame-across, direction-down — the bundle draws
  `drawImage(img, frame*frameW, dir*frameH)`, and `outfit/15.png` measures 576×256 for a 9-frame,
  4-direction, 64×64 sheet. So one frame is a `background-position`, not a canvas.
- 100 of our 276 monsters carry a `mask`; the bundle composites base+mask keyed on
  `` `${e}:${t.head},${t.body},${t.legs},${t.feet}` `` — colours that arrive with creature state.
- `packages/web/src/config/environment.config.ts` — the only place allowed to read
  `import.meta.env`; `apiUrl` is the pattern `spriteBaseUrl` follows.
- `BossResponseDto.gameKey` and `BossSummonResponseDto.gameKey` already ship on the generated
  client, so the manifest join key is on the wire today — no DTO change, no codegen run.
- `docs/explorations/README.md` — the read-only boundary. Fetching an image the game already serves
  to your own browser is on the safe side of it; nothing here originates a frame.

## Blockers:
- **Every rendered sprite is a request to the game's host.** Accepted as a known cost, not a
  blocker: sprites are tiny (`object/3350.png` is 671 bytes) and carry
  `cache-control: public, max-age=21600`, so a boss grid is 96 requests once and none thereafter.
- **1380 of 9,760 items have a sprite.** The uncovered 8,380 are mostly scenery and quest junk
  (`mushroom corkscrew stairs`, `white tapestry`), but whether the *equipped and looted* subset is
  fully covered is unmeasured — the breakdown should check the equipment read model's real
  `game_key` values against the manifest before assuming the fallback is rare.
- **`item.game_key` is the join key and nothing enforces it matches the manifest's casing.** The
  1380/1380 subset check passed on `data/items.json`, not on what roadmap 02 actually wrote to the
  `item` table.
