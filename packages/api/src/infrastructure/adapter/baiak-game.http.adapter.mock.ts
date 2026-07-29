/**
 * A recorded-shape `characters.list` batch envelope, reduced to the fields the client parses. The
 * structure mirrors the live response documented in `wiki/09-api-trpc.md` and the reference script
 * `.claude/skills/character-snapshot/scripts/fetch_characters.py`.
 */
export function mockCharactersListResponseFactory() {
  const mockCharactersListResponse = [
    {
      result: {
        data: [
          {
            id: 42,
            name: 'Finorio',
            vocation: 'paladin',
            level: 120,
            experience: 1_234_567,
            gold: 89_000,
            saveVersion: 7,
            hpMax: 1_300,
            mpMax: 1_850,
            state: {
              stamina: 2_520,
              skills: { magic: 22, distance: 95, shielding: 60, melee: 12, fist: 10 },
              tree: { p_might: 10, p_aim: 5, p_marksman: 1 },
              equipment: {
                weapon: {
                  name: 'falcon bow',
                  tier: 3,
                  upLevel: 2,
                  attrs: [
                    { id: 5, level: 3 },
                    { id: 18, level: 2 },
                    { id: 1, level: 1 },
                  ],
                  imbues: [
                    { id: 'strike', tier: 3, ms: 7_200_000 },
                    { id: 'vampirism', tier: 2, ms: 3_600_000 },
                  ],
                },
                helmet: {
                  name: 'golden helmet',
                  tier: 0,
                  attrs: [],
                  imbues: [],
                },
              },
              rotation: ['exori con', null, null, null],
            },
          },
          {
            id: 43,
            name: 'Fineco',
            vocation: 'druid',
            level: 80,
            experience: 400_000,
            gold: 12_000,
            state: {
              stamina: 1_000,
              skills: { magic: 60 },
              // Every key here has to exist in the seeded talent catalog
              // (`.claude/skills/tibia-idle-build/scripts/nodes.json`) — an unknown one is a 404
              // from the aggregate, not a parse failure.
              tree: { d_nature: 8 },
              equipment: {},
            },
          },
        ],
      },
    },
  ];

  return { mockCharactersListResponse };
}
