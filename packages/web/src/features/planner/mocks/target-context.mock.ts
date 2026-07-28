import { HttpResponse, http } from 'msw';

import {
  getTargetContextControllerHuntContextMockHandler,
  getTargetContextControllerMonsterContextMockHandler,
  getTargetContextControllerTargetsMockHandler,
} from '@/api/generated/target-contexts/target-contexts.msw';

import type { TargetCatalog, TargetContext, TargetOption } from '../types/target-context.type';

/**
 * Builders for the target-context shapes, typed as the generated contract so an API change breaks
 * the fixtures at compile time rather than leaving tests green against a stale shape.
 */
export function aTargetOption(overrides: Partial<TargetOption> = {}): TargetOption {
  return {
    huntId: 1,
    huntKey: 'troll-cave',
    huntName: 'Troll Cave',
    minLevel: 1,
    stageBossMonsterId: null,
    stageBossName: null,
    ...overrides,
  };
}

export function aTargetCatalog(overrides: Partial<TargetCatalog> = {}): TargetCatalog {
  return {
    targets: [
      aTargetOption(),
      aTargetOption({
        huntId: 2,
        huntKey: 'elf-lair',
        huntName: 'Elf',
        minLevel: 8,
        stageBossMonsterId: 42,
        stageBossName: 'Elf Scout',
      }),
    ],
    variants: ['monster', 'boss', 'stage_boss'],
    objectives: ['dps', 'sustain', 'ehp', 'xp_per_hour', 'gold_per_hour'],
    ...overrides,
  };
}

/** Troll Cave as the API builds it: the pool average, certain, with a spawn cadence. */
export function aTargetContext(overrides: Partial<TargetContext> = {}): TargetContext {
  return {
    kind: 'hunt',
    targetKey: 'troll-cave',
    targetName: 'Troll Cave',
    resistances: [
      { element: 'physical', value: 0 },
      { element: 'energy', value: 20 },
      { element: 'earth', value: -10 },
      { element: 'fire', value: 0 },
      { element: 'ice', value: 0 },
      { element: 'holy', value: 10 },
      { element: 'death', value: -10 },
    ],
    effectiveHp: 200,
    incomingDamageMix: [
      { element: 'physical', value: 1 },
      { element: 'energy', value: 0 },
      { element: 'earth', value: 0 },
      { element: 'fire', value: 0 },
      { element: 'ice', value: 0 },
      { element: 'holy', value: 0 },
      { element: 'death', value: 0 },
    ],
    expectedFightDurationMs: 8800,
    monsterCount: 4,
    spawnCadenceMs: 2200,
    maxKillsPerHour: 1636.3636363636363,
    stageBossKey: null,
    constraints: { vocation: 'knight', level: 100, ownedItemKeys: [] },
    isUncertain: false,
    unverifiedFields: [],
    snapshotId: 1,
    hash: 'a'.repeat(64),
    ...overrides,
  };
}

/** A stage boss: the multipliers are applied, and the fields doc 12 has not resolved are named. */
export function anUnverifiedTargetContext(overrides: Partial<TargetContext> = {}): TargetContext {
  return aTargetContext({
    kind: 'stage_boss',
    targetKey: 'elf_scout',
    targetName: 'Elf Scout',
    effectiveHp: 600,
    expectedFightDurationMs: null,
    monsterCount: 1,
    spawnCadenceMs: null,
    maxKillsPerHour: null,
    isUncertain: true,
    unverifiedFields: ['expectedFightDurationMs', 'effectiveHp', 'incomingDamageMix'],
    ...overrides,
  });
}

export function targetsHandler(catalog: TargetCatalog) {
  return getTargetContextControllerTargetsMockHandler(catalog);
}

export function huntContextHandler(context: TargetContext) {
  return getTargetContextControllerHuntContextMockHandler(context);
}

export function monsterContextHandler(context: TargetContext) {
  return getTargetContextControllerMonsterContextMockHandler(context);
}

/**
 * The endpoints failing. Orval's handlers only ever produce a 200, so an error state needs a
 * hand-written one — that is the whole reason this is not `server.use(generatedHandler(...))`.
 */
export function targetsErrorHandler() {
  return http.get('*/target-contexts/targets', () =>
    HttpResponse.json({ message: 'boom' }, { status: 500 }),
  );
}

export function huntContextNotFoundHandler() {
  return http.get('*/target-contexts/hunts/:huntId', () =>
    HttpResponse.json({ message: 'No hunt with that id' }, { status: 404 }),
  );
}
