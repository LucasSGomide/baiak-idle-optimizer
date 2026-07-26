# 01 — Database foundation

**Depends on:** — · **Status:** not-started · **Estimate:** 10

## Context
- The repo's facts live in four incompatible places: JSON in `data/`, Python literals inside skill
  scripts, markdown tables, and NDJSON captures. Nothing joins. This feature creates the single
  Postgres schema every other feature reads from, plus the provenance needed to know *when* a fact
  was true. Everything downstream is blocked on it.

## Technical Details:
- **Back-end** — scaffold `packages/api` per `docs/architecture-api.md`; Drizzle schemas live in
  `config/database/schemas/`, never imported by `domain/`.
- **Back-end** — `config` module reads `DATABASE_URL`; no `process.env` at call sites.
- **Infra** — Postgres runs locally via `docker compose` (official `postgres` image, named volume for
  persistence). `DATABASE_URL` points at `localhost`; no managed database provider.
- **Database** — reference tables: `monster`, `monster_resist`, `monster_loot`, `hunt`,
  `hunt_monster`, `item`, `item_attr`, `talent_node`, `talent_node_effect`, `spell`, `imbuement`.
- **Database** — provenance: `game_snapshot` (bundle url + sha256, fetched_at, `monster_mult` jsonb,
  `active_events` jsonb). Reference rows are upserted by natural game key; only `game_snapshot`
  accumulates.
- **Database** — owned tables: `character`, `character_snapshot`, `capture`, `wave`, `combat_event`,
  `cast_event`, `snapshot_stat`.
- **Database** — surrogate `bigint` PKs everywhere; natural game keys (`troll_cave`, `glooth_bandit`)
  are unique constraints, not primary keys, so a later multi-account migration is additive.
- **Database** — every exposed enum gets an explicit `enumName` (gotcha #2): `Vocation`, `Element`,
  `EquipSlot`, `CombatEventKind`, `Tier`, `ImbuementTier`.
- **Dependencies** — `drizzle-orm`, `drizzle-kit`, `pg` (node-postgres driver), `@nestjs/*`,
  `@testcontainers/postgresql`.
- **Seeders** — `config/database/seeders/` structure only; actual data loading is doc 02.
- **Front-end** — none.

### Technical References:
- `docs/architecture-api.md` — layer rules, DAO vs repository split, read path bypasses the domain.
- `docs/gotchas.md` #1 (build Nest before SST), #2 (`enumName`), #3 (domain ≠ schema), #4 (no use
  case imports a use case).
- `docs/naming.md` — file naming for schemas, mappers, use cases.
- Drizzle `pgEnum` + `drizzle-kit generate` — migrations are generated and committed.
- Storage is local disk, so there is no hard size ceiling; doc 04's row-volume budget still applies
  as a sanity check on query cost.
- `data/server-config.json` — shape of `adminConfig.monsterMult` and `adminConfig.events` that
  `game_snapshot` stores verbatim.
- Element set is fixed at seven: `physical, energy, earth, fire, ice, holy, death`.
- Equipment slots observed in `characters.list`: `weapon, ammo, shield, helmet, armor, legs, boots,
  amulet, ring` (+ `trinket` exists in `items.json`).
- Vocations: `knight, paladin, sorcerer, druid, monk` — `nodes.json` keys them `K P S D M`.

## Blockers:
- None. This is the root of the dependency tree.
- Commit the `docker-compose.yml` (Postgres version pinned) before the first migration is generated,
  so every run targets the same server version.
