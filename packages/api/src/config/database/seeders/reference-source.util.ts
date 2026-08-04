import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type {
  ReferenceSources,
  SourceBosses,
  SourceHunts,
  SourceImbuements,
  SourceItems,
  SourceMonsters,
  SourceResistConflicts,
  SourceServerConfig,
  SourceSpells,
  SourceTalentTrees,
} from './reference-source.type';

/**
 * Reads the committed extraction output into the shapes `reference-source.type.ts` declares.
 *
 * This is not seeder-private: the reference CLI, the integration setup and six seeder integration
 * tests all read the same bundle, so the read stays one function they share rather than eight
 * copies of `readFileSync`.
 */

/** `packages/api/{src,dist}/config/database/seeders` → the repository root. */
const REPOSITORY_ROOT = resolve(__dirname, '../../../../../..');
const DATA_ROOT = resolve(REPOSITORY_ROOT, 'data');
const NODES_PATH = resolve(REPOSITORY_ROOT, '.claude/skills/tibia-idle-build/scripts/nodes.json');

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export function loadReferenceSources(): ReferenceSources {
  return {
    serverConfig: readJson<SourceServerConfig>(resolve(DATA_ROOT, 'server-config.json')),
    monsters: readJson<SourceMonsters>(resolve(DATA_ROOT, 'monsters.json')),
    hunts: readJson<SourceHunts>(resolve(DATA_ROOT, 'hunts.json')),
    bosses: readJson<SourceBosses>(resolve(DATA_ROOT, 'bosses.json')),
    resistConflicts: readJson<SourceResistConflicts>(
      resolve(DATA_ROOT, 'resist-table-conflicts.json'),
    ),
    items: readJson<SourceItems>(resolve(DATA_ROOT, 'items.json')),
    spells: readJson<SourceSpells>(resolve(DATA_ROOT, 'spells.json')),
    imbuements: readJson<SourceImbuements>(resolve(DATA_ROOT, 'imbuements.json')),
    talentTrees: readJson<SourceTalentTrees>(NODES_PATH),
  };
}
