# 01 — Sprite config, manifest hook and the `<Sprite>` component

**Roadmap:** [46](../../roadmap/46-sprite-images.md) · **Scope:** front-end · **Depends on:** —

## Context
- Nothing in the app can render a sprite until three things exist: a base URL read through config, a
  hook that fetches the game's sprite manifest, and a component that turns a name into an image.
- This slice wires no screen. It ends with the component rendering both sprite shapes against a
  mocked manifest, so it is provable on its own and the two call-site slices become pure wiring.
- Two shapes, one component. Items are a single 32×32 PNG. Monsters are a spritesheet and need a
  crop, which is the only non-obvious rendering logic in the whole item.

## Technical details
- **Front-end** — `spriteBaseUrl` joins `apiUrl` in `config/environment.config.ts`, read from
  `VITE_SPRITE_BASE_URL` (non-negotiable 4 — never `import.meta.env` at a call site).
  `.env.example` gains the entry, value `https://baiakidle.com/api/things`.
- **Front-end** — a `useSpriteManifest` query hook fetches `${spriteBaseUrl}/manifest.json` once per
  session. `cache-control: public, max-age=21600` means the browser serves it from cache for 6h; no
  revalidation logic to write, no `staleTime` tuning beyond letting it be long.
- **Front-end** — the manifest reflects any `Origin` back in `access-control-allow-origin`, so this
  is a plain cross-origin `fetch`, not a call through the generated API client.
- **Front-end** — `items` maps name → path (`"bow" → object/3350.png?v=4`). `monsters` maps name →
  `{file, frameW, frameH, directions, frames, walkStart, durations, mask?}`
  (`"troll" → outfit/15.png?v=4`).
- **Front-end** — one `<Sprite>` component covers both: items render an `<img>` at 32×32; monsters
  render a `frameW`×`frameH` div with `background-position` at frame 0 of the south-facing row,
  `image-rendering: pixelated`.
- **Front-end** — sheet layout is frame-across, direction-down, so frame 0 of direction *d* is
  `background-position: 0 -(d * frameH)px`. Do **not** hard-code 64 — `frameW`/`frameH` vary
  (5 monsters are 32×32) and come from the manifest entry.
- **Front-end** — the 100 monsters carrying a `_mask.png` render untinted, and the `mask` field is
  ignored. The tint colours are `{head, body, legs, feet}` from live creature state and exist
  nowhere in this repo.
- **Front-end** — a name absent from the manifest renders no image at all, and the manifest still
  loading renders no image. The slot keeps its size in both cases so rows do not jump.

## Acceptance criteria
- [ ] `(unit)` `environment.config.ts` throws at module load when `VITE_SPRITE_BASE_URL` is missing or not a URL, matching how `VITE_API_URL` is validated
- [ ] `(integration)` `useSpriteManifest` requests `${spriteBaseUrl}/manifest.json` and exposes the `items` and `monsters` maps, with MSW serving a fixture manifest
- [ ] `(integration)` two components mounting `useSpriteManifest` in the same session produce one network request
- [ ] `(unit)` `<Sprite kind="item" name="bow" />` renders an `<img>` whose `src` is `${spriteBaseUrl}/object/3350.png?v=4`
- [ ] `(unit)` `<Sprite kind="monster" name="troll" />` renders a 64×64 element with `background-position: 0 -128px` — frame 0 of the south-facing row
- [ ] `(unit)` a monster entry with `frameW`/`frameH` of 32 renders a 32×32 element and offsets by 32, not 64
- [ ] `(unit)` a name absent from the manifest renders no `<img>` and no background image, and still occupies its slot
- [ ] `(unit)` a monster carrying a `mask` renders from its base file only, ignoring the mask
- [ ] `(unit)` `<Sprite>` renders nothing rather than throwing while the manifest query is still loading

## References
- `https://baiakidle.com/api/things/manifest.json` — 200 with no `Authorization` header. Five keys:
  `monsters` (369), `items` (1380), `floor`, `effects`, `missiles`. Verified 2026-08-04.
- Sheet layout verified against the game bundle, which draws
  `drawImage(img, frame*frameW, dir*frameH)`; `outfit/15.png` measures 576×256 for a 9-frame,
  4-direction, 64×64 sheet.
- `packages/web/src/config/environment.config.ts` — the only place allowed to read
  `import.meta.env`; `apiUrl` is the pattern `spriteBaseUrl` follows.
- `packages/web/src/shared/ui/` — where a component used by more than one feature lives;
  `data-table.component.tsx` is the naming precedent.
- `packages/web/src/features/planner/hooks/use-graph-viewport.hook.ts` — the `.hook.ts` suffix and
  its colocated `.hook.test.tsx`.
- `packages/web/src/test/render.setup.tsx` — the render helper the component tests use.
- `docs/architecture-web.md` — config module rules, and the integration tier running on MSW.
- `docs/naming.md` — the file-suffix list is closed (non-negotiable 8); `.hook.ts` and
  `.component.tsx` are both on it.
- `docs/gotchas.md` #6 — only `VITE_`-prefixed vars reach the browser bundle, and `src/config` is
  the only reader.

## Implement with
`/web-feature`
