# Naming standards

Every file: **`kebab-case.<purpose>.ts`**. The purpose suffix is mandatory — a file without one is a
naming bug.

```
character-level.vo.ts
create-character.use-case.ts
character.controller.ts
create-character.dto.ts
```

Tests sit next to the file they test and repeat its full name:

```
create-character.use-case.test.ts                    unit
character.drizzle.repository.integration.test.ts     integration (real DB / MSW)
character.repository.mock.ts                         reusable mock factory (unit)
character.repository.integration.mock.ts             seed helper (integration only)
```

There is **no `test/` or `tests/` subfolder** — test and mock files sit directly beside their
source.

## Purpose suffixes

| Concept | Suffix |
| --- | --- |
| Entity | `.entity.ts` |
| Aggregate | `.aggregate.ts` |
| Value object | `.vo.ts` |
| Repository interface / impl | `.repository.ts` |
| DAO interface / impl | `.dao.ts` |
| Use case | `.use-case.ts` |
| Controller | `.controller.ts` |
| DTO | `.dto.ts` |
| Guard | `.guard.ts` |
| Exception filter | `.filter.ts` |
| NestJS module | `.module.ts` |
| Drizzle schema | `.schema.ts` |
| Seeder | `.seeder.ts` |
| React component | `.component.tsx` |
| Page / route component | `.page.tsx` |
| Hook | `.hook.ts` |
| Decorator | `.decorator.ts` |
| Enum | `.enum.ts` |
| Type alias | `.type.ts` |
| Interface | `.interface.ts` |
| Config | `.config.ts` |
| Mapper (domain ↔ persistence) | `.mapper.ts` |
| Injectable validator (DB-read validation) | `.validator.ts` |
| Test mock factory | `.mock.ts` |
| CLI command (`entry-point/cli/`) | `.cli.ts` |
| Outbound API client interface / impl | `.client.ts` |
| Blob/file storage interface / impl | `.storage.ts` |
| Injectable application service (computation shared by use cases) | `.service.ts` |
| Source loader (reads committed data files) | `.loader.ts` |
| Wire-format reader (pure, parses an external format into typed readings) | `.reader.ts` |
| Test harness (containers, app bootstrap) | `.harness.ts` |
| Pure helper module (no state, no framework) | `.util.ts` |
| Router / route-tree definition | `.router.ts` |
| MSW request handlers for a feature | `.msw.mock.ts` |
| Architecture rule test (layer boundaries) | `.architecture.test.ts` |
| Committed expected-value fixture read by a test | `.fixture.json` |

Not listed? Pick a short, singular, lowercase noun for the role and add it to this table in the same
change. Don't invent a second suffix for a role that already has one.

## Resolved ambiguities

- **Components and pages use `.tsx`**, not `.ts` — they contain JSX. The suffix is unchanged.
- **Concrete infrastructure classes name their technology**: `character.drizzle.repository.ts`
  implementing `character.repository.ts` in `domain/repository/`. Interface and implementation share
  the base name so they are obviously paired.
- **Class names mirror the file**: `create-character.use-case.ts` exports `CreateCharacterUseCase`.
  Interfaces are not prefixed with `I` — `CharacterRepository` is the interface,
  `DrizzleCharacterRepository` the implementation.
- **DAOs are entity-shaped, not query-shaped**: one `character.dao.ts` exporting a `CharacterDao`
  with a method per read, implemented by `character.drizzle.dao.ts`. Not one file and one DI token
  per query (`get-character-summary.dao.ts`) — the file count is not worth it at this size. The
  trade-off is a widening interface; when a DAO's methods stop sharing a subject, split it by
  subject rather than by query.
- **Interface files are not `.port.ts`.** The interface takes the role suffix (`.repository.ts`,
  `.dao.ts`) and the implementation prefixes its technology into the same base name. One rule, not
  two.
- **DI tokens are `SCREAMING_SNAKE_CASE` `Symbol` constants declared beside their interface**:
  `export const CHARACTER_REPOSITORY = Symbol('CharacterRepository')` in
  `character.repository.ts`. Never a bare string, never a separate `tokens.ts`.
- **Generated code keeps its generator's filenames.** Drizzle migrations, Orval's output in
  `packages/web/src/api/generated/` and Shadcn components in `packages/web/src/shared/ui/` are
  written by a tool and re-derived on demand; renaming them would be undone on the next run. Every
  hand-written file obeys the suffix rule.
- **Entry-point files keep their tool's expected name** — `main.ts`, `main.tsx`, `vite.config.ts`.
  The build looks them up by name.
- **Barrel files (`index.ts`) are not used.** Import from the concrete path; it keeps the layer of an
  import visible at the call site.
