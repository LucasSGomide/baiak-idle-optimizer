# Known limitations

What you have to know before trusting a number that comes out of this database.

**This is not a backlog.** Work that is committed to lives in `docs/roadmap/`; ideas being weighed
live in `docs/explorations/`; build and wiring traps live in `docs/gotchas.md`. What lands here is
narrower: a property of the data or the tooling that will quietly mislead an analysis. Every entry
says who owns the fix, or says plainly that nobody does.

Add an entry when a measurement session discovers one. Delete it when the item that owns it ships —
an entry with no live consequence is noise.

---

## Snapshot links decay on their own

`character_snapshot.captured_at` moves forward whenever the same build is snapshotted again, but
`capture.start_snapshot_id` was resolved against that timestamp and then frozen. A link that was
correct when the capture loaded can end up pointing at a snapshot taken *after* the run ended.

Captures 86 and 87 both link snapshot 78, whose `captured_at` is 05:31:48 — after both runs. This
also makes `compare-run-pair` refuse the pair, because equal start snapshots read as "no respec
between them".

**Nothing looks wrong when this happens.** Check the linked snapshot's `captured_at` against the
capture window before trusting any provenance.

*Owner:* [roadmap 53](../roadmap/53-snapshot-links-decay-as-captured-at-moves.md).

## A snapshot can be fresh and still wrong

The recording protocol says to confirm a **new** `character_snapshot` row was created. That is
necessary and not sufficient. Snapshot 80 was created 91 ms into capture 87 and is missing
`critDmg`, `melee` and the `critChance 5` row that its neighbours 79 and 81 both carry — it caught
the character sheet mid-weapon-swap.

Compare a new snapshot against the one before it. A build that lost stats it should still have is a
snapshot taken too early, not a build that changed.

*Owner:* [exploration 09](../explorations/09-forcing-the-game-to-persist-state.md).

## `taken` events carry no `amount` — the damage is in `hp`

Every `combat_event` row with `kind = 'taken'` has a null `amount`. The damage that landed is in
`hp`. Any query that sums `amount` over `taken` returns zero for every capture ever recorded.

The "share of party damage taken" figures in [`stat-weights.md`](stat-weights.md)
§*Disqualifying runs* — 91.3%, 80.4–80.5%, 25.6% — are **hit counts**, not damage. By `hp` the same
runs read 92.9, 85.2, 83.5 and 35.2, and on a single-target boss the two bases diverge by up to 11
points. Say which basis any share you quote is on.

*Owner:* nobody. The data is complete; only the wording was ever wrong.

## The knight's hits can never be attributed

`combat_event.source_kind` comes from `fx.projectile.missileId`, which exists for things that fly
and not for melee. The paladin is solved; the knight is not, and no amount of re-loading will change
it. The basic-attack versus spell split is paladin-only.

*Owner:* nobody. [Roadmap 07](../roadmap/07-rotation-analysis.md) wants it party-wide and does not
currently cover it.

## `emptyTickShare` is meaningless on a boss

The share of attacks whose own interval held no damage is the direct test of "the extra attacks
miss". Against a boss it cannot fire: the spell rotation puts damage in every swing window, so all
four standalone boss captures read exactly **0** against ~1% on trash.

Restricting the test to `basic` hits would restore it — the source split already exists, the
empty-tick test was not moved onto it.

*Owner:* nobody. It is an input to [roadmap 49](../roadmap/49-attack-speed-on-a-standalone-boss.md),
not part of it.

## Captures 68–71 can never be attributed or back-filled

They were recorded before the recorder kept `fx.projectile`. Those frames were dropped before
storage, so no re-load recovers them. They come back wholly unattributed, and that is the correct
answer for them rather than a bug.

*Owner:* nobody. Unfixable by construction.

## Boss HP and defence scaling is unexplained

Measured at ~9.45× base against no combination of the published multipliers. It does not block
measuring a *ratio* between two arms on the same boss, but it does block turning that ratio into a
predicted damage number.

*Owner:* [roadmap 12](../roadmap/12-boss-run-support.md), as a blocker.

## The crit multiplier is not constant

Two runs on the same build with `critDmg 40` measured 1.87× and 2.04× on physical hits. The game's
bonuses panel also disagrees with the measured crit *rate*. Every crit figure in the knowledge base
is what was measured, unadjusted.

*Owner:* [roadmap 38](../roadmap/38-capture-data-collection-gaps.md), gap B.

## `report-parity` cannot pass on a fresh clone

It loads two real hunt captures from `tools/socket-capture/captures/`, which is gitignored — the
files are 37 MB and 29 MB and deliberately out of git. Without them the suite fails with
`ENOENT ... copyfile` and `make check` exits non-zero.

Read the actual failure before assuming it is this one. In August 2026 the same 16 specs were
failing on a Nest DI error instead, and that was a real regression sitting behind an
expected-red suite.

*Owner:* nobody. Environmental.
