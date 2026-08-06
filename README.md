# tibia-idle

A planning and measurement tool for [Baiak Idle](https://baiakidle.com): it reads your characters
off the game's API, records real combat off the game socket, and turns both into numbers you can
plan a build against.

Two things live in this repo:

- **The application** — a NestJS API and a React front-end in a pnpm monorepo, under `packages/`.
- **The game knowledge base** — mechanics, builds and measurements, written up by hand. See
  [`docs/knowledge-base/README.md`](docs/knowledge-base/README.md).

## Quickstart

Needs Node 22 or newer, [pnpm](https://pnpm.io) and Docker (for Postgres).

```bash
make setup    # install deps, create each package's .env from its example
make dev      # Postgres, migrations, the API and the Vite dev server
```

The web app serves from `http://localhost:5173`, the API from `http://localhost:3000`. `make help`
lists every target.

## Configuration

`make setup` copies both `.env.example` files into place and the defaults work as-is. Three things
are worth knowing:

- **`BAIAK_TOKEN`** (`packages/api/.env`) is empty by default and is required only for
  `make character-snapshot`. Read it from the game tab: DevTools > Application > Local Storage >
  `baiak-idle-token`. It is a session credential — keep it in the environment, never in a committed
  file.
- **Postgres** runs in Docker via `make db-up`, which `make dev` calls for you. `make db-reset`
  drops the volume and re-applies every migration.
- **The capture userscript must be installed by hand** — combat capture is dead without it, and it
  is the least discoverable step here. Install
  `tools/socket-capture/baiak-socket-capture.user.js` into Tampermonkey; see
  [`tools/socket-capture/README.md`](tools/socket-capture/README.md).

Every other variable is documented inline in the two `.env.example` files. Both packages read
configuration only through their `config` module, never `process.env` at a call site.

## What it does today

| Screen | What it does |
|---|---|
| `/characters` | Your roster, pulled from the game API. The sync button takes an immutable snapshot per character |
| `/captures` | Every recorded combat session |
| `/captures/$id` | The report for one session — measured damage, crit rate, elemental split |
| `/captures/compare` | Two sessions side by side |
| `/planner/talents` | Talent tree planner: node graph, worth-it filters, import codes |
| `/planner/target` | Target context — the monster set a build is being planned against |
| `/bosses` | Boss catalog |

Recording is driven from the game page itself: run `make dev`, install the userscript, then press
Record on the game tab. The panel talks to the local API, which content-addresses each capture and
stores it under `CAPTURE_STORAGE_ROOT` (`.captures/`); its report is on screen at `/captures/$id`.

## Testing

`make check` is the full gate; `make check-fast` is everything that does not need Docker. There is
no CI pipeline — a lefthook pre-commit hook runs the fast subset locally (`pnpm install` wires it,
`--no-verify` bypasses it), and the rest is run by hand.

Two things that are easy to get wrong:

- **`make codegen-check`** proves the committed OpenAPI spec and the generated client are current.
  `pg` connects lazily, so emitting the spec needs a `DATABASE_URL` set to *something* — it
  validates the value but never opens a connection. Any dummy URL works.
- **`make test-integration`** needs Docker running but no database and no `DATABASE_URL`:
  `@testcontainers/postgresql` boots its own Postgres.

## Where it is heading

Three lines of work, in rough order. The live table — what is ready, what is blocked, what is
already shipped — is in [`docs/roadmap/README.md`](docs/roadmap/README.md).

- **Path of Building for Baiak** — saved builds, a stat registry with per-key combination rules, and
  an evaluate endpoint, growing into predicted damage and effective HP.
- **AI build suggestion** — a foundation the per-section suggesters (talents, resistances, rotation,
  gear, imbuements) each build on.
- **Better capture data** — deaths and party wipes, and closing the gaps where measured numbers
  reproduce cleanly but do not yet make sense.

## Contributing

Read [`CLAUDE.md`](CLAUDE.md) first — it points at the architecture standards for each package,
[`docs/naming.md`](docs/naming.md), and [`docs/gotchas.md`](docs/gotchas.md). The dependency rules
are enforced by oxlint, not by convention: a violation names the gotcha it broke.
