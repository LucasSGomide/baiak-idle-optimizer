/**
 * Which slice of a capture a rolled-up number covers. Domain twin of the `CaptureSegment` Postgres
 * enum — values must stay identical (gotcha #3 keeps the declarations separate), and the shared
 * `enumName` is `'CaptureSegment'` (gotcha #2).
 *
 * `ALL` is stored rather than derived at read time: boss waves are 15.7% of all combat events, so
 * the split is the point, and a reader that wants the whole capture should not have to write a
 * conditional aggregate to get it.
 */
export enum CaptureSegment {
  BOSS = 'boss',
  TRASH = 'trash',
  ALL = 'all',
}
