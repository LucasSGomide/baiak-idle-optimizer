/**
 * The frozen `report.py -o` numbers the parity spec asserts against, typed so a change to the
 * shape is a compile error rather than a silent mismatch. Converted verbatim from the retired
 * `report-parity.fixture.json` — every number here was frozen once, by hand, and must not be
 * edited to make a test pass.
 */

export interface ElementParityType {
  hits: number;
  damage: number;
}

export interface ParityFixtureType {
  combatlogEntries: number;
  dealt: Record<
    string,
    {
      hits: number;
      damage: number;
      crits: number;
      kills: number;
      byElement: Record<string, ElementParityType>;
    }
  >;
  taken: Record<string, { hp: number; manaDrained: number; hits: number }>;
  healing: Record<
    string,
    {
      healOtherCount: number;
      healOtherAmount: number;
      healSelfCount: number;
      healSelfAmount: number;
      healedTargets: Record<string, number>;
    }
  >;
  potions: Record<string, { count: number; manaRestored: number; hpRestored: number }>;
  yield: { xp: number; xpEvents: number; gold: number; goldEvents: number };
  memberVocations: Record<string, string>;
}

export const MOCK_REPORT_PARITY: Record<string, ParityFixtureType> = {
  '2026-07-25T00-43-35-484Z.ndjson': {
    combatlogEntries: 33768,
    dealt: {
      druid: {
        hits: 12266,
        damage: 10538390,
        crits: 114,
        kills: 1751,
        byElement: {
          earth: {
            hits: 6146,
            damage: 5007732,
          },
          ice: {
            hits: 2113,
            damage: 3938227,
          },
          fire: {
            hits: 4007,
            damage: 1592431,
          },
        },
      },
      paladin: {
        hits: 12929,
        damage: 5560145,
        crits: 464,
        kills: 953,
        byElement: {
          holy: {
            hits: 8488,
            damage: 3643496,
          },
          physical: {
            hits: 4441,
            damage: 1916649,
          },
        },
      },
    },
    taken: {
      paladin: {
        hp: 730680,
        manaDrained: 0,
        hits: 3401,
      },
      druid: {
        hp: 0,
        manaDrained: 172839,
        hits: 926,
      },
    },
    healing: {
      druid: {
        healOtherCount: 824,
        healOtherAmount: 455298,
        healSelfCount: 0,
        healSelfAmount: 0,
        healedTargets: {
          Finório: 455298,
        },
      },
      paladin: {
        healOtherCount: 0,
        healOtherAmount: 0,
        healSelfCount: 36,
        healSelfAmount: 14004,
        healedTargets: {},
      },
    },
    potions: {
      druid: {
        count: 2526,
        manaRestored: 1010400,
        hpRestored: 0,
      },
      paladin: {
        count: 860,
        manaRestored: 228800,
        hpRestored: 199800,
      },
    },
    yield: {
      xp: 11462052,
      xpEvents: 5408,
      gold: 3640716,
      goldEvents: 2704,
    },
    memberVocations: {
      '0': 'paladin',
      '1': 'druid',
    },
  },
  '2026-07-25T03-07-27-955Z.ndjson': {
    combatlogEntries: 25441,
    dealt: {
      druid: {
        hits: 9396,
        damage: 8105725,
        crits: 61,
        kills: 1394,
        byElement: {
          earth: {
            hits: 5022,
            damage: 4002544,
          },
          ice: {
            hits: 1609,
            damage: 3023956,
          },
          fire: {
            hits: 2765,
            damage: 1079225,
          },
        },
      },
      paladin: {
        hits: 9738,
        damage: 4541484,
        crits: 98,
        kills: 730,
        byElement: {
          holy: {
            hits: 6281,
            damage: 3344337,
          },
          physical: {
            hits: 3457,
            damage: 1197147,
          },
        },
      },
    },
    taken: {
      paladin: {
        hp: 553904,
        manaDrained: 0,
        hits: 2587,
      },
      druid: {
        hp: 0,
        manaDrained: 123838,
        hits: 646,
      },
    },
    healing: {
      druid: {
        healOtherCount: 576,
        healOtherAmount: 339060,
        healSelfCount: 0,
        healSelfAmount: 0,
        healedTargets: {
          Finório: 339060,
        },
      },
      paladin: {
        healOtherCount: 0,
        healOtherAmount: 0,
        healSelfCount: 18,
        healSelfAmount: 7467,
        healedTargets: {},
      },
    },
    potions: {
      druid: {
        count: 1916,
        manaRestored: 766400,
        hpRestored: 0,
      },
      paladin: {
        count: 564,
        manaRestored: 162800,
        hpRestored: 120600,
      },
    },
    yield: {
      xp: 9053190,
      xpEvents: 4248,
      gold: 2855243,
      goldEvents: 2124,
    },
    memberVocations: {
      '0': 'paladin',
      '1': 'druid',
    },
  },
};
