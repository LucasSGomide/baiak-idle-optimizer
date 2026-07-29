import type {
  CharacterResponseDto,
  CharacterSnapshotResponseDto,
  SnapshotCharactersResponseDto,
  SnapshotEquipmentResponseDto,
  SnapshotImbuementResponseDto,
  SnapshotStatResponseDto,
  SnapshotTalentResponseDto,
  StatSource,
} from '@/api/generated/model';

/**
 * The panel renders from props, so it may not import the generated client (architecture-web.md,
 * Enforced rules 2). Aliasing the generated shapes here keeps the components typed by the contract
 * without reaching for it themselves — a contract change still fails the typecheck.
 */
export type Character = CharacterResponseDto;
export type CharacterSnapshot = CharacterSnapshotResponseDto;
export type SnapshotEquipment = SnapshotEquipmentResponseDto;
export type SnapshotImbuement = SnapshotImbuementResponseDto;
export type SnapshotStat = SnapshotStatResponseDto;
export type SnapshotTalent = SnapshotTalentResponseDto;
export type SnapshotStatSource = StatSource;
/** What one sync run reported: `{ seen, inserted, deduplicated }`, straight off the wire. */
export type SnapshotCharactersResult = SnapshotCharactersResponseDto;
