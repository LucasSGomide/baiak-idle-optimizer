# 34 — Capture recording hygiene: snapshots, naming, deletion

**Depends on:** 19 · **Status:** done · **Estimate:** 5

> Broken down 2026-07-31 into [docs/tasks/34-capture-recording-hygiene/](../tasks/34-capture-recording-hygiene/).
> The three blockers below were settled first; each decision is recorded there.

## Context
- A capture links to whatever character snapshot happened to be newest, and nothing forces one to
  exist. Captures 5 and 6 (both Draken, 2026-07-31) both point at `start_snapshot_id = 4`, taken
  2026-07-30 23:42 — roughly 13 hours before either run. The talent respec performed between the two
  runs is recorded nowhere, so the pair is unusable as an A/B: only the operator's memory
  distinguishes them.
- `end_snapshot_id` is null on every capture recorded so far, so nothing records what the character
  looked like when a run finished either.
- Captures are identified by id and hunt name only. Two Draken runs ten minutes apart are
  indistinguishable in any listing, which is exactly the case a controlled experiment creates.
- There is no way to delete a capture. A run spoiled mid-way — the operator walked away, the party
  wiped, the wrong build was loaded — stays in the data set and silently pollutes any aggregate
  built over it.
- This blocks 32: every run that item needs is a labelled pair, and none of the three requirements
  above exist today.

## Technical Details:
- **Back-end** — take a character snapshot when recording starts and again when it stops, and link
  both to the capture. Snapshotting is already a command (`make character-snapshot` →
  `character:snapshot`); the gap is that nothing invokes it around a recording.
- **Back-end** — a snapshot taken at stop must be linked as `end_snapshot_id`, which the schema
  already carries and nothing populates.
- **Back-end** — dedupe still applies: `03-character-snapshots.md` deduplicates on `build_hash`, so
  a snapshot at start and stop with no build change is one row referenced twice, not two rows. Do
  not defeat that to force a second row.
- **Back-end** — a capture gets an optional operator-supplied name, settable at record time and
  editable afterwards. It is a label, never an identity — nothing groups or dedupes on it.
- **Back-end** — deleting a capture. `wave`, `capture_member` and `capture_stat` already cascade;
  what needs deciding is whether deletion is a hard delete or a flag, and what happens to a
  `character_snapshot` referenced only by the deleted capture.
- **Database** — a nullable `name` column on `capture`. Deletion may need no schema change at all.
- **Front-end** — name and delete on the captures screen; the recorder control on the game page
  (doc 19) is where a name would be entered at record time.

### Technical References:
- `packages/api/src/config/database/schemas/capture.schema.ts` — `start_snapshot_id` and
  `end_snapshot_id` both exist and are nullable; only the start one is ever written.
- `Makefile:66` — `character-snapshot` runs `character:snapshot`, the command a recording should
  invoke rather than reimplement.
- `docs/roadmap/19-recorder-control.md` — recording is started and stopped from the game page, so
  that control is where the snapshot hooks and the name field belong.
- `docs/roadmap/03-character-snapshots.md` — the `build_hash` dedupe that a start/stop pair must not
  break.
- Observed 2026-07-31: captures 5 and 6, 34 waves each, 5,541 `dealt` events between them,
  structurally a perfect pair and unusable for lack of a label.

## Blockers:
- **Resolved 2026-07-31 — hard delete, not a soft-delete flag.** A flag would have to be filtered on
  in every doc 05 aggregate and every listing forever, and forgetting it once silently corrupts a
  number. Deletion is rare and operator-driven. Every child of `capture` already declares
  `onDelete: 'cascade'`, so it is one `DELETE` and no migration. `character_snapshot` rows are left
  alone — they are deduplicated on `build_hash` and shared, and record a build rather than a run.
- **Resolved 2026-07-31 — the stop snapshot fires on every recording.** Only-on-request makes the
  A/B protocol depend on the operator remembering, which is the failure this item exists to fix. The
  cost is one `characters.list` read per boundary, and `build_hash` dedupe means an unchanged build
  is one row referenced twice.
- **Resolved 2026-07-31 — a levelup mid-recording does not stop the recorder.** Levelling adds one
  talent point that is not spent mid-run plus small HP/mana, which does not move a damage rate
  meaningfully. Roadmap 04's "flag, do not split" stance stands, and roadmap 32 task 01 already
  divides by the homogeneous segment. Party wipes are the signal that actually matters and nothing
  records them — that became [35](35-party-wipes-and-death-history.md).
- **Linking needed no design at all.** `load-capture.use-case.ts:337` already resolves both snapshot
  ids by time-bracketing the capture window; both sides were null only because no snapshot existed
  on either side of a run. Ordering — start snapshot before the window, stop snapshot after it — is
  the whole correctness question.
