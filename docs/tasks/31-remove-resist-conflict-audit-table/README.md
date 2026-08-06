# 31 — Remove the resist-conflict audit table

Sliced by direction of the dependency: the API stops reading the JSON and drops the table first, then
the artefact and the script that writes it are deleted. Doing it the other way round would leave the
seeder pointed at a missing file.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-drop-resist-conflict-from-api.md) | Drop resist_conflict from the API | back-end | — | 0/8 | not-started |
| [02](02-retire-the-artefact-and-its-producer.md) | Retire the artefact and its producer | back-end | 01 | 0/5 | not-started |
