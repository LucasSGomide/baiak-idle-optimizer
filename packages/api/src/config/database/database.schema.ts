// Barrel files are banned (docs/naming.md). This module is not a barrel: it composes the single
// Drizzle schema object the connection and the test harness are built from. Every table slice adds
// exactly one import line here.

import * as boss from './schemas/boss.schema';
import * as capture from './schemas/capture.schema';
import * as character from './schemas/character.schema';
import * as enums from './schemas/enums.schema';
import * as filterPreset from './schemas/filter-preset.schema';
import * as gameSnapshot from './schemas/game-snapshot.schema';
import * as hunt from './schemas/hunt.schema';
import * as imbuement from './schemas/imbuement.schema';
import * as item from './schemas/item.schema';
import * as monster from './schemas/monster.schema';
import * as rarityAttribute from './schemas/rarity-attribute.schema';
import * as resistConflict from './schemas/resist-conflict.schema';
import * as spell from './schemas/spell.schema';
import * as statCalibration from './schemas/stat-calibration.schema';
import * as talentNode from './schemas/talent-node.schema';
import * as vocation from './schemas/vocation.schema';

export const databaseSchema = {
  ...boss,
  ...capture,
  ...character,
  ...enums,
  ...filterPreset,
  ...gameSnapshot,
  ...hunt,
  ...imbuement,
  ...item,
  ...monster,
  ...rarityAttribute,
  ...resistConflict,
  ...spell,
  ...statCalibration,
  ...talentNode,
  ...vocation,
};
