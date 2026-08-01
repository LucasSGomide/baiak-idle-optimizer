import { BOSS_HP_FACTOR, effectiveBossHp, toDealtElements } from './boss-stats.vo';
import { Element } from './element.enum';

describe('effectiveBossHp', () => {
  it('should scale Oberon’s 60,000 to the 270,000 the bosstiary shows', () => {
    expect(effectiveBossHp(60_000)).toBe(270_000);
  });

  it('should be base HP times the one named factor, wherever the factor is later corrected', () => {
    expect(effectiveBossHp(3_200)).toBe(3_200 * BOSS_HP_FACTOR);
    expect(effectiveBossHp(850_000)).toBe(850_000 * BOSS_HP_FACTOR);
  });
});

describe('toDealtElements', () => {
  it('should drop healing, which is not a damage element', () => {
    expect(toDealtElements(['physical', 'healing', 'holy'])).toEqual([
      Element.PHYSICAL,
      Element.HOLY,
    ]);
  });

  it('should return an empty list for a boss whose only ability is healing', () => {
    expect(toDealtElements(['healing', 'healing'])).toEqual([]);
  });

  it('should return an empty list for the one boss that declares no abilities at all', () => {
    expect(toDealtElements([])).toEqual([]);
  });

  it('should name each element once however many abilities deal it', () => {
    expect(toDealtElements(['fire', 'fire', 'death'])).toEqual([Element.FIRE, Element.DEATH]);
  });

  it('should drop an element outside the seven rather than inventing a slot for it', () => {
    expect(toDealtElements(['fire', 'not_an_element'])).toEqual([Element.FIRE]);
  });
});
