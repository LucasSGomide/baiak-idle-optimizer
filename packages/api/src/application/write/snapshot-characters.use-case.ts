import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  CharacterSnapshot,
  type StatReferenceValuesType,
} from '../../domain/aggregate/character-snapshot.aggregate';
import {
  CHARACTER_SNAPSHOT_REPOSITORY,
  type CharacterSnapshotRepository,
} from '../../domain/repository/character-snapshot.repository';
import { equipSlotFromGameValue } from '../../domain/value-object/equip-slot.enum';
import { imbuementTierFromGameIndex } from '../../domain/value-object/imbuement-tier.enum';
import { tierFromGameIndex } from '../../domain/value-object/tier.enum';
import { vocationFromGameValue } from '../../domain/value-object/vocation.enum';
import { BAIAK_GAME_PORT, type BaiakGamePort, type ParsedCharacter } from '../port/baiak-game.port';
import { STAT_REFERENCE_DAO, type StatReferenceDao } from '../dao/stat-reference.dao';

export interface SnapshotCharactersResultType {
  seen: number;
  inserted: number;
  deduplicated: number;
}

/**
 * The one place a capture happens: fetch `characters.list`, persist a snapshot per character —
 * dedupe by build hash lives in the repository, not here — and flatten each newly inserted
 * snapshot's stat vector. The CLI is a thin shell over this class, and roadmap 04's capture hooks
 * will call it too (never the command, and never another use case — gotcha #4).
 */
@Injectable()
export class SnapshotCharactersUseCase {
  private readonly logger = new Logger(SnapshotCharactersUseCase.name);

  constructor(
    @Inject(BAIAK_GAME_PORT) private readonly baiakGamePort: BaiakGamePort,
    @Inject(CHARACTER_SNAPSHOT_REPOSITORY)
    private readonly characterSnapshotRepository: CharacterSnapshotRepository,
    @Inject(STAT_REFERENCE_DAO) private readonly statReferenceDao: StatReferenceDao,
  ) {}

  async execute(): Promise<SnapshotCharactersResultType> {
    const characters = await this.baiakGamePort.listCharacters();
    const capturedAt = new Date();

    let inserted = 0;
    let deduplicated = 0;

    for (const parsed of characters) {
      const snapshot = this.toSnapshot(parsed, capturedAt);

      // Flattening is the aggregate's own behaviour; this layer only fetches what it multiplies
      // against. The vector rides on the snapshot, so `save` commits it in the same transaction.
      const report = snapshot.flatten(await this.referenceValuesFor(snapshot));

      if (report.unknownAttributeGameIds.length > 0) {
        this.logger.warn('Unknown rarity attributes skipped while flattening', {
          gameId: snapshot.gameId,
          attributeGameIds: report.unknownAttributeGameIds,
        });
      }

      if (report.unmappedAttributeGameIds.length > 0) {
        this.logger.warn('Rarity attributes with no stat-key mapping skipped while flattening', {
          gameId: snapshot.gameId,
          attributeGameIds: report.unmappedAttributeGameIds,
        });
      }

      if (report.unknownImbuementGameKeys.length > 0) {
        this.logger.warn('Unknown imbuements skipped while flattening', {
          gameId: snapshot.gameId,
          imbuementGameKeys: report.unknownImbuementGameKeys,
        });
      }

      const result = await this.characterSnapshotRepository.save(snapshot);

      if (result.deduplicated) deduplicated += 1;
      else inserted += 1;
    }

    const summary = { seen: characters.length, inserted, deduplicated };
    this.logger.log('Character snapshots captured', summary);

    return summary;
  }

  /**
   * The reference values flattening multiplies against, fetched for exactly what this build wears.
   * The aggregate never reaches for a DAO — it is handed the numbers.
   */
  private async referenceValuesFor(snapshot: CharacterSnapshot): Promise<StatReferenceValuesType> {
    const nodeGameKeys = snapshot.talents.map((talent) => talent.nodeGameKey);
    const attributeGameIds = [
      ...new Set(
        snapshot.equipment.flatMap((piece) =>
          piece.attributes.map((attribute) => attribute.attributeGameId),
        ),
      ),
    ];
    const itemGameKeys = [...new Set(snapshot.equipment.map((piece) => piece.itemGameKey))];
    // `<gameId>:<tier>` is the imbuement row's own identity — the tier is not applied afterwards.
    const imbuementGameKeys = [
      ...new Set(
        snapshot.equipment.flatMap((piece) =>
          piece.imbuements.map((each) => `${each.imbuementGameId}:${each.tier}`),
        ),
      ),
    ];

    return {
      talentEffects:
        nodeGameKeys.length === 0
          ? []
          : await this.statReferenceDao.findTalentEffects(nodeGameKeys),
      rarityAttributes:
        attributeGameIds.length === 0
          ? []
          : await this.statReferenceDao.findRarityAttributes(attributeGameIds),
      imbuementEffects:
        imbuementGameKeys.length === 0
          ? []
          : await this.statReferenceDao.findImbuementEffects(imbuementGameKeys),
      itemBaseStats:
        itemGameKeys.length === 0
          ? []
          : await this.statReferenceDao.findItemBaseStats(itemGameKeys),
    };
  }

  private toSnapshot(parsed: ParsedCharacter, capturedAt: Date): CharacterSnapshot {
    return CharacterSnapshot.create({
      gameId: parsed.gameId,
      name: parsed.name,
      vocation: vocationFromGameValue(parsed.vocation),
      level: parsed.level,
      capturedAt,
      skills: parsed.skills,
      volatile: parsed.volatile,
      talents: Object.entries(parsed.treeRanks)
        .filter(([, rank]) => rank > 0)
        .map(([nodeGameKey, rank]) => ({ nodeGameKey, rank })),
      equipment: parsed.equipment.map((piece) => ({
        slot: equipSlotFromGameValue(piece.slot),
        itemGameKey: piece.itemGameKey,
        tier: tierFromGameIndex(piece.tier),
        attributes: piece.attributes.map((attribute) => ({
          attributeGameId: attribute.attributeGameId,
          level: attribute.level,
        })),
        imbuements: piece.imbuements.map((imbuement) => ({
          imbuementGameId: imbuement.gameId,
          tier: imbuementTierFromGameIndex(imbuement.tier),
          msRemaining: imbuement.msRemaining,
        })),
      })),
    });
  }
}
