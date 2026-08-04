import { SpellGroup } from '../../../domain/entity/fx-event.entity';
import { Element } from '../../../domain/value-object/element.enum';
import { ImbuementTier } from '../../../domain/value-object/imbuement-tier.enum';
import {
  ELEMENT_VALUES,
  IMBUEMENT_TIER_VALUES,
  SPELL_ELEMENT_VALUES,
  SPELL_GROUP_VALUES,
} from './enums.schema';

/**
 * The Postgres enums and their domain twins are declared separately on purpose (gotcha #3), which
 * only works while the value sets stay byte-identical. Nothing but a test enforces that.
 */
describe('shared enum vocabulary', () => {
  it('should keep SPELL_GROUP_VALUES identical to the SpellGroup domain twin', () => {
    expect([...SPELL_GROUP_VALUES]).toEqual(Object.values(SpellGroup));
  });

  it('should keep IMBUEMENT_TIER_VALUES identical to the ImbuementTier domain twin', () => {
    expect([...IMBUEMENT_TIER_VALUES]).toEqual(Object.values(ImbuementTier));
  });

  it('should keep ELEMENT_VALUES identical to the Element domain twin', () => {
    expect([...ELEMENT_VALUES]).toEqual(Object.values(Element));
  });

  /**
   * `SpellElement` is `Element` plus `healing`, composed rather than re-listed — the client derives
   * `healing` from `exura*` words and it is not a damage element, so it cannot join `Element`
   * without inventing a healing resistance on every monster.
   */
  it('should extend the elements with healing and nothing else for spells', () => {
    expect([...SPELL_ELEMENT_VALUES]).toEqual([...ELEMENT_VALUES, 'healing']);
  });
});
