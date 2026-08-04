---
name: api-feature
description: Scaffold or extend a back-end slice in packages/api — a use case, controller, DTO, domain object, repository/DAO pair, port/adapter, Drizzle schema or migration. Use when the user asks to add an endpoint, command, query, aggregate, entity, value object, repository, DAO, seeder or migration to the NestJS API, or asks to review back-end code against project standards.
---

# Back-end slice

Read [docs/architecture-api.md](../../../docs/architecture-api.md), [docs/naming.md](../../../docs/naming.md)
and [docs/gotchas.md](../../../docs/gotchas.md) first. This skill is the checklist, those are the rules.

## Decide the path first

**Write (command)?** → aggregate/entity behaviour + `domain/repository` interface +
`application/write` use case + `infrastructure/repository` implementation.

**Read (query)?** → `application/dao` interface + `infrastructure/dao` implementation, called by an
`application/read` use case — or, if the controller would only forward the call, directly by the
controller. No aggregate loading, ever.

Getting this wrong is the most common mistake — a query that loads an aggregate to render a list is
wrong even though it works.

## The flow every write endpoint follows

```
DTO → controller (validate/authorise/delegate only)
    → use case: repository.findX() → aggregate methods → repository.save()
    → mapper → response DTO
```

If your slice does not look like that, stop and say why before writing it.

## Build order

1. **Domain** — aggregate/entity/value object. Private constructor, static `create(props)` (which is
   also how it loads from the DB), `public readonly` identity, `private _x` + getter for mutable
   state, `ReadonlyArray` collection getters, intention-named void mutators. No public setters, no
   framework imports. Throw `@nestjs/common` exceptions — never a custom error class. Unit test it
   before anything else exists, with zero mocks.
2. **Contract** — the repository interface (`domain/repository/`), DAO interface
   (`application/dao/`), or a `.port.ts` (`application/port/`) for anything else injectable. Name
   methods after the intent. Lookups are `find*` and return `T | undefined`; never `get*` that
   throws.
3. **Use case** — one file, one `execute`. Depends only on step 2's interfaces. Never imports
   another use case (gotcha #4). If it needs a DB-read check before saving, that goes in an
   `@Injectable()` `.validator.ts`, which is the only sanctioned way a write path touches a DAO.
4. **Drizzle schema + migration** — `config/database/schemas/`, then generate the migration.
   Never edit an applied migration.
5. **Implementation** — `infrastructure/repository|dao|adapter/`, with an explicit `.mapper.ts`
   between rows and domain objects (gotcha #3). `save()` is an upsert and does its own resolution of
   what the aggregate carries onto rows — it never takes a parent id plus rows.
6. **Entry point** — controller + DTOs in `entry-point/http/`, plus a `.mapper.ts` in
   `entry-point/http/mapper/` for domain → response DTO. `class-validator` on every input field;
   `@ApiProperty` on every field; `enumName` on every enum (gotcha #2); declared response types and
   status codes.
7. **Wiring** — bind interface tokens to implementations in `config/modules/`.
8. **Tests** — everything is tested. Use `/api-test`; it owns the conventions.

## Suffixes are a closed set

`docs/naming.md` lists every legal suffix. **Do not invent one, and do not reach for a retired one**
(`.client`, `.storage`, `.interface`, `.reader`, `.loader`, `.harness`, `.fixture.json`). If your
file does not fit an existing suffix, the code almost certainly belongs inside something that
already has one — and if it genuinely does not, ask before adding to the table.

`.service.ts` in particular is **not** a general home for logic: it means a domain service
orchestrating two aggregates, and nothing else.

## The quality gate

**Run `make check-fast` before you report the slice as done, and `make check` if you touched
anything under `infrastructure/`, `config/database/` or a controller.** These are not optional and
not a formality — there is no pipeline to catch it later, and the pre-commit hook runs only a
subset.

| Target | Runs | When |
| --- | --- | --- |
| `make check-fast` | format, lint, typecheck, unit tests | after every slice — no Docker needed |
| `make check` | the above + `tsc` build + integration tests | before handing off; needs Docker |
| `make api-lint-fix` / `make api-format` | oxlint `--fix`, then prettier | to clear what the gate reports |

Two failure modes to expect, because they are easy to misread:

- **`no-restricted-imports`** is the dependency rule from `docs/architecture-api.md`, encoded in
  `packages/api/.oxlintrc.json`. The error message names the gotcha. It is never fixed by adding an
  override — it means the code is in the wrong layer.
- **`make api-build` passing does not mean the code typechecks.** `tsconfig.build.json` excludes
  every `*.test.ts` and `*.mock.ts`. Only `make api-typecheck` covers those.

Report the real output. Never claim a gate passed without having run it.

## Before you call it done

- [ ] The write path is DTO → controller → use case → aggregate → `repository.save()` upsert.
- [ ] Repositories take and return domain objects only; bespoke shapes came from a DAO.
- [ ] Nothing in `domain/` or `application/` imports Nest (beyond `@nestjs/common` exceptions),
      Drizzle, or a DTO.
- [ ] Every new file has a suffix from `docs/naming.md`'s closed list.
- [ ] No custom error classes; no `console.*`; no `process.env` outside `config/`.
- [ ] Every enum crossing the API boundary has a shared `enumName`.
- [ ] Migration generated and committed; seeder updated if the new table needs baseline data.
- [ ] `make check-fast` is green (or `make check` — see above), with the output shown.
- [ ] **If this came from a `docs/tasks/` file: tick every acceptance criterion you actually
      proved, and only those. A criterion with no passing test behind it stays unticked — say
      which and why.** Then run `/roadmap-sync`, which turns those ticks into statuses and
      ordering. `make check-fast` fails if you skip it.
