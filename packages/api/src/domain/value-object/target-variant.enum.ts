/**
 * Which server multiplier table a monster is fought under. The game scales the same creature three
 * ways, and the factors live in the capture's `game_snapshot` (`adminConfig.monsterMult`) — this
 * enum names the row to read, it does not carry the numbers.
 */
export enum TargetVariant {
  MONSTER = 'monster',
  BOSS = 'boss',
  STAGE_BOSS = 'stage_boss',
}
