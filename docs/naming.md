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
| Test mock factory | `.mock.ts` |
| Test harness (containers, app bootstrap) | `.harness.ts` |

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
- **Barrel files (`index.ts`) are not used.** Import from the concrete path; it keeps the layer of an
  import visible at the call site.
