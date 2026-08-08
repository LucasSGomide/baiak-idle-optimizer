import { Inject, Injectable } from '@nestjs/common';

import { BossRunQualification } from '../../domain/value-object/boss-run-qualification.vo';
import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import {
  ATTACK_RECONCILIATION_DAO,
  type AttackReconciliationDao,
  type AttackReconciliationRowReadModel,
} from '../dao/attack-reconciliation.dao';
import {
  SEGMENT_DAMAGE_DAO,
  type SegmentDamageDao,
  type SegmentDamageReadModel,
} from '../dao/segment-damage.dao';

/**
 * Whether each boss run may be pooled into an arm — the rule applied before any damage number is
 * read, which is the only thing that makes it a pre-registration rather than a preference.
 *
 * **A missing capture is not an error here.** Every other read turns an unknown id into a 404
 * because a caller asked for one thing and there is nothing to show; this one is handed a list an
 * operator typed and reports on what exists. Refusing the whole batch over one stale id would make
 * the qualifying step annoying enough to skip, which is the outcome the rule exists to prevent.
 */
@Injectable()
export class QualifyBossRunsUseCase {
  constructor(
    @Inject(SEGMENT_DAMAGE_DAO) private readonly segmentDamageDao: SegmentDamageDao,
    @Inject(ATTACK_RECONCILIATION_DAO)
    private readonly attackReconciliationDao: AttackReconciliationDao,
  ) {}

  async execute(captureIds: number[]): Promise<BossRunQualification[]> {
    if (captureIds.length === 0) return [];

    const [damages, reconciliation] = await Promise.all([
      Promise.all(
        captureIds.map((captureId) => this.segmentDamageDao.findSegmentDamage(captureId)),
      ),
      this.attackReconciliationDao.listReconciliation(captureIds),
    ]);

    return damages
      .filter((damage): damage is SegmentDamageReadModel => damage !== undefined)
      .map((damage) => this.qualify(damage, reconciliation))
      .sort((a, b) => a.captureId - b.captureId);
  }

  private qualify(
    damage: SegmentDamageReadModel,
    reconciliation: AttackReconciliationRowReadModel[],
  ): BossRunQualification {
    const taken = damage.groups.filter((group) => group.kind === CombatEventKind.TAKEN);
    const rows = reconciliation.filter((row) => row.captureId === damage.window.captureId);
    const sum = <T>(items: T[], pick: (item: T) => number) =>
      items.reduce((total, item) => total + pick(item), 0);

    return BossRunQualification.create({
      captureId: damage.window.captureId,
      startedAt: damage.window.startedAt,
      endedAt: damage.window.endedAt,
      heterogeneousAt: damage.window.heterogeneousAt,
      // By vocation, because a party holds one of each (there is no "is the tank" flag) and the
      // knight is the only member whose share of incoming damage means anything.
      //
      // `events` and not `amount`: a `taken` event never carries an amount — its damage is in `hp`
      // (roadmap 35) — and the 91%/80.5%/25% shares in `stat-weights.md` reproduce exactly from hit
      // counts, which is what the 88% threshold was calibrated against. The DAO does not expose
      // `hp`, and adding it is the change a damage-weighted share would need.
      tankHitsTaken: sum(
        taken.filter((group) => group.vocation === Vocation.KNIGHT),
        (group) => group.events,
      ),
      partyHitsTaken: sum(taken, (group) => group.events),
      // Whole-capture, unlike the damage above: `attack_tick` is not windowed to the segment. On a
      // qualifying run the two agree, and `discardedShare` is what says whether they can.
      ticks: sum(rows, (row) => row.ticks),
      emptyTicks: sum(rows, (row) => row.emptyTicks),
      dealtEvents: sum(rows, (row) => row.dealt),
    });
  }
}
