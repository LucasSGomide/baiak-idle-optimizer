import { Inject, Injectable, Logger } from '@nestjs/common';

import { CharacterSnapshot } from '../../domain/aggregate/character-snapshot.aggregate';
import {
  CHARACTER_SNAPSHOT_REPOSITORY,
  type CharacterSnapshotRepository,
} from '../../domain/repository/character-snapshot.repository';
import { equipSlotFromGameValue } from '../../domain/value-object/equip-slot.enum';
import { imbuementTierFromGameIndex } from '../../domain/value-object/imbuement-tier.enum';
import { tierFromGameIndex } from '../../domain/value-object/tier.enum';
import { vocationFromGameValue } from '../../domain/value-object/vocation.enum';
import {
  BAIAK_GAME_CLIENT,
  type BaiakGameClient,
  type ParsedCharacter,
} from '../client/baiak-game.client';
import { StatFlatteningService } from './stat-flattening.service';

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
    @Inject(BAIAK_GAME_CLIENT) private readonly baiakGameClient: BaiakGameClient,
    @Inject(CHARACTER_SNAPSHOT_REPOSITORY)
    private readonly characterSnapshotRepository: CharacterSnapshotRepository,
    // The explicit @Inject keeps the class a value import — `import type` would erase the
    // constructor metadata Nest resolves the dependency from.
    @Inject(StatFlatteningService) private readonly statFlatteningService: StatFlatteningService,
  ) {}

  async execute(): Promise<SnapshotCharactersResultType> {
    const characters = await this.baiakGameClient.listCharacters();
    const capturedAt = new Date();

    let inserted = 0;
    let deduplicated = 0;

    for (const parsed of characters) {
      const snapshot = this.toSnapshot(parsed, capturedAt);
      const result = await this.characterSnapshotRepository.save(snapshot);

      if (result.deduplicated) {
        deduplicated += 1;
        continue;
      }

      inserted += 1;
      await this.statFlatteningService.flatten(snapshot, result.snapshotId);
    }

    const summary = { seen: characters.length, inserted, deduplicated };
    this.logger.log('Character snapshots captured', summary);

    return summary;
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
