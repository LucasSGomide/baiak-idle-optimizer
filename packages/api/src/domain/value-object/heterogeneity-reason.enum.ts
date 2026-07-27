/**
 * Why a capture's character state is not uniform across its window — the flag that tells a reader
 * the numbers inside may not compare. `IMBUEMENT_EXPIRY` is in the vocabulary but not yet produced:
 * an expiry reaches the linker as a `build_hash` change and is reported as `BUILD_CHANGE`, since
 * `ms_remaining` is outside the hash but the imbuement's disappearance is not. Shared `enumName` is
 * `'HeterogeneityReason'` (gotcha #2).
 */
export enum HeterogeneityReason {
  LEVELUP = 'levelup',
  IMBUEMENT_EXPIRY = 'imbuement_expiry',
  BUILD_CHANGE = 'build_change',
}
