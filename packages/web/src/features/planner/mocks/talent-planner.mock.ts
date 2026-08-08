import { HttpResponse, http } from 'msw';

import type {
  FilterPreset,
  ImportedBuild,
  PlannerCharacter,
  MarginalLadder,
  MarginalLadderEntry,
  NodeScore,
  TreeScore,
  TalentEvaluation,
  TalentEvaluationError,
  TalentNode,
  TalentTree,
} from '../types/talent-planner.type';

/**
 * Builders for the talent-planner shapes, typed as the generated contract so an API change breaks
 * the fixtures at compile time rather than leaving tests green against a stale shape.
 */
export function aTalentNode(overrides: Partial<TalentNode> = {}): TalentNode {
  return {
    gameKey: 'p_might',
    name: 'Might',
    tier: 0,
    col: 1,
    kind: 'small',
    cost: 1,
    maxRank: 10,
    requires: [],
    effects: [{ effectKey: 'atkPct', value: 1.5, isPerRank: true }],
    ...overrides,
  };
}

export function aTalentTree(overrides: Partial<TalentTree> = {}): TalentTree {
  return {
    vocation: 'paladin',
    fullCost: 185,
    nodes: [
      aTalentNode(),
      aTalentNode({
        gameKey: 'p_zealot',
        name: 'Zealot',
        tier: 2,
        col: 1,
        kind: 'notable',
        cost: 40,
        maxRank: 1,
        requires: ['p_divine_grace', 'p_crusader'],
        effects: [{ effectKey: 'critChance', value: 5, isPerRank: false }],
      }),
    ],
    ...overrides,
  };
}

export function aTalentEvaluation(overrides: Partial<TalentEvaluation> = {}): TalentEvaluation {
  return {
    vocation: 'paladin',
    level: 100,
    budget: 100,
    spent: 6,
    unspent: 94,
    stats: [{ statKey: 'atkPct', value: 4.5, source: 'talent' }],
    buildCode: 'BT1-P100-0003',
    ...overrides,
  };
}

export function aLadderEntry(overrides: Partial<MarginalLadderEntry> = {}): MarginalLadderEntry {
  return {
    nodeGameKey: 'p_might',
    nodeName: 'Might',
    nextRank: 4,
    pointCost: 4,
    statDelta: [{ statKey: 'atkPct', value: 1.5, source: 'talent' }],
    scorePerPoint: 0.375,
    ...overrides,
  };
}

export function aMarginalLadder(overrides: Partial<MarginalLadder> = {}): MarginalLadder {
  return {
    objective: 'dps',
    targetKey: 'troll-cave',
    targetName: 'Troll Cave',
    spent: 6,
    budgetRemaining: 94,
    entries: [aLadderEntry()],
    unverifiedFields: ['atkPct', 'damageModel'],
    calibratedFields: ['atkPct'],
    isUncertain: true,
    ...overrides,
  };
}

/** The 400 the evaluator answers an illegal allocation with — one entry per offending node. */
export function anEvaluationError(
  overrides: Partial<TalentEvaluationError> = {},
): TalentEvaluationError {
  return {
    statusCode: 400,
    message: 'The allocation is not legal for a level 100 paladin',
    violations: [
      {
        rule: 'missing_prerequisite',
        nodeGameKey: 'p_zealot',
        prerequisiteOptions: ['p_divine_grace', 'p_crusader'],
        message: 'Zealot (p_zealot) requires at least 1 rank in Divine Grace (p_divine_grace)',
      },
    ],
    ...overrides,
  };
}

export function aNodeScore(overrides: Partial<NodeScore> = {}): NodeScore {
  return {
    nodeGameKey: 'p_might',
    nodeName: 'Might',
    heldRank: 0,
    nextRank: 1,
    pointCost: 1,
    unlockCost: 0,
    pathCost: 1,
    statScore: 1.5,
    statTier: 'excellent',
    statIntensity: 1,
    specialScore: null,
    specialTier: null,
    specialIntensity: null,
    specialUnratedReason: null,
    affordability: 'affordable',
    ...overrides,
  };
}

export function aTreeScore(overrides: Partial<TreeScore> = {}): TreeScore {
  return {
    filterKey: 'dps',
    filterName: 'Damage',
    targetName: 'No target',
    spent: 6,
    budgetRemaining: 94,
    nodes: [
      aNodeScore(),
      // Locked behind two nodes nothing is held in — the state the graph greys out, and the state
      // the client is forbidden from deriving for itself.
      aNodeScore({
        nodeGameKey: 'p_zealot',
        nodeName: 'Zealot',
        pointCost: 40,
        unlockCost: 6,
        pathCost: 46,
        statScore: 0.1,
        statTier: 'weak',
        affordability: 'locked',
      }),
    ],
    unverifiedFields: ['damageModel'],
    calibratedFields: ['atkPct'],
    ...overrides,
  };
}

export function aFilterPreset(overrides: Partial<FilterPreset> = {}): FilterPreset {
  return {
    key: 'paladin_holy',
    name: 'Holy damage',
    description: 'Holy damage and the spell power behind it',
    objective: 'dps',
    emphasis: { dmg_holy: 1, atkPct: 0.6 },
    isPassThrough: false,
    isVocationSpecific: true,
    ...overrides,
  };
}

export function aFilterCatalog(presets?: FilterPreset[]) {
  return {
    presets: presets ?? [
      aFilterPreset(),
      aFilterPreset({
        key: 'dps',
        name: 'Damage',
        description: 'Every offensive stat, unnarrowed',
        emphasis: {},
        isPassThrough: true,
        isVocationSpecific: false,
      }),
    ],
  };
}

export function anImportedBuild(overrides: Partial<ImportedBuild> = {}): ImportedBuild {
  return {
    vocation: 'druid',
    level: '147',
    budget: 147,
    ranks: [{ nodeGameKey: 'p_might', rank: 4 }],
    ...overrides,
  };
}

export function aPlannerCharacter(overrides: Partial<PlannerCharacter> = {}): PlannerCharacter {
  return {
    gameId: 'char-1',
    name: 'Rook',
    vocation: 'paladin',
    snapshot: {
      capturedAt: '2026-08-01T10:00:00.000Z',
      lastSeenAt: '2026-08-01T10:00:00.000Z',
      level: 183,
      skills: {},
      talents: [{ nodeGameKey: 'p_might', nodeName: 'Might', rank: 6 }],
      equipment: [],
      stats: [],
    },
    ...overrides,
  };
}

const BASE = '*/talents/trees';

export const talentTreeHandler = (tree: TalentTree) =>
  http.get(`${BASE}/:vocation`, () => HttpResponse.json(tree));

export const talentTreeErrorHandler = () =>
  http.get(`${BASE}/:vocation`, () => new HttpResponse(null, { status: 404 }));

export const evaluationHandler = (evaluation: TalentEvaluation) =>
  http.post(`${BASE}/:vocation/evaluation`, () => HttpResponse.json(evaluation));

export const evaluationErrorHandler = (error: TalentEvaluationError) =>
  http.post(`${BASE}/:vocation/evaluation`, () => HttpResponse.json(error, { status: 400 }));

export const scoresHandler = (score: TreeScore) =>
  http.post(`${BASE}/:vocation/scores`, () => HttpResponse.json(score));

export const scoresErrorHandler = (message: string, status = 404) =>
  http.post(`${BASE}/:vocation/scores`, () => HttpResponse.json({ message }, { status }));

export const filtersHandler = (catalog: ReturnType<typeof aFilterCatalog>) =>
  http.get('*/talents/filters/:vocation', () => HttpResponse.json(catalog));

export const importHandler = (build: ImportedBuild) =>
  http.post('*/talents/import', () => HttpResponse.json(build));

export const importErrorHandler = (message: string) =>
  http.post('*/talents/import', () => HttpResponse.json({ message }, { status: 400 }));

export const charactersHandler = (characters: PlannerCharacter[]) =>
  http.get('*/characters', () => HttpResponse.json(characters));
