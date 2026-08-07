/**
 * What a capture is a recording of. Domain twin of the `CaptureKind` Postgres enum — values must
 * stay identical (gotcha #3 keeps the declarations separate), and the shared `enumName` is
 * `'CaptureKind'` (gotcha #2).
 *
 * Two kinds because two exist. A hunt announces waves and its combat is attributed to them; a
 * standalone boss run announces none, so every hit on the boss belonged to no wave and was dropped
 * (roadmap 50). Doc 12's wider taxonomy stops here until something records a third kind.
 */
export enum CaptureKind {
  HUNT = 'hunt',
  BOSS_RUN = 'boss_run',
}
