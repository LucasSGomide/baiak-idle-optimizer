/**
 * Why a `special_*` effect carries no score.
 *
 * Every one of these is a **refusal to guess**, and they are separated rather than collapsed into
 * one "unknown" because they have different fixes: one waits on a wiki page, one waits on roadmap
 * 35 collecting a signal that is not recorded anywhere, and one is just this filter not asking.
 *
 * A node with a reason renders **uncoloured**. Dark green means "bad pick", and none of these is
 * that claim.
 *
 * Shared `enumName` (gotcha #2): `SpecialUnratedReason`.
 */
export enum SpecialUnratedReason {
  /**
   * The mechanism is undocumented. `special_tactics` says "+100 tactics levels per rank" and nothing
   * in `docs/knowledge-base/wiki/` says what a tactics level does — roadmap 32 measured its *damage* (+3.9% on the
   * knight, null on the paladin) without ever explaining it, so a tier would assert an understanding
   * nobody has.
   */
  UNDOCUMENTED = 'undocumented',
  /**
   * The mechanism is clear but nothing in the model it acts on exists. `special_momentum` cuts spell
   * cooldowns and there is no rotation model to shorten.
   */
  NOT_MODELLED = 'not_modelled',
  /**
   * The value depends on a signal no capture records. `special_gift_of_life` is worth its death
   * frequency, and no party death is recorded anywhere — roadmap 35 owns collecting it.
   */
  NOT_COLLECTED = 'not_collected',
  /** The filter gives this effect no emphasis. Not a gap in the model — a gap in the question. */
  NOT_ASKED_FOR = 'not_asked_for',
}
