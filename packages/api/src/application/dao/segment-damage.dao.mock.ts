import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import { Element } from '../../domain/value-object/element.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import type {
  SegmentDamageDao,
  SegmentDamageReadModel,
  SegmentEventGroupReadModel,
} from './segment-damage.dao';

/**
 * Capture 11 (`Tactics On`, hunt 45, 2026-07-31 21:56:21–22:01:16) scaled to round numbers — the
 * first pair that was ever comparable, so the shape here is the shape the item actually measures.
 */
const STARTED_AT = new Date('2026-07-31T21:56:21.410Z');
const ENDED_AT = new Date('2026-07-31T22:01:16.765Z');

export function mockGroup(
  overrides?: Partial<SegmentEventGroupReadModel>,
): SegmentEventGroupReadModel {
  return {
    characterId: 1,
    characterName: 'Finório',
    vocation: Vocation.PALADIN,
    kind: CombatEventKind.DEALT,
    element: Element.HOLY,
    amount: 366_000,
    events: 774,
    measured: 774,
    ...overrides,
  };
}

export function mockSegmentDamageReadModelFactory(overrides?: Partial<SegmentDamageReadModel>): {
  mockSegmentDamageReadModel: SegmentDamageReadModel;
} {
  return {
    mockSegmentDamageReadModel: {
      window: {
        captureId: 11,
        startedAt: STARTED_AT,
        endedAt: ENDED_AT,
        heterogeneousAt: null,
      },
      groups: [
        mockGroup(),
        mockGroup({ element: Element.PHYSICAL, amount: 60_000, events: 200, measured: 200 }),
        mockGroup({
          characterId: 2,
          characterName: 'Finéco',
          vocation: Vocation.DRUID,
          element: Element.EARTH,
          amount: 329_070,
          events: 543,
          measured: 543,
        }),
      ],
      ...overrides,
    },
  };
}

export function mockSegmentDamageDaoFactory() {
  const { mockSegmentDamageReadModel } = mockSegmentDamageReadModelFactory();

  const mockSegmentDamageDao: jest.Mocked<SegmentDamageDao> = {
    findSegmentDamage: jest.fn().mockResolvedValue(mockSegmentDamageReadModel),
  };

  return { mockSegmentDamageDao, mockSegmentDamageReadModel };
}
