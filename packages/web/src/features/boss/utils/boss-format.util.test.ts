import { describe, expect, it } from 'vitest';

import { formatDropPercent, formatItemAttrValue, itemAttrLabel } from './boss-format.util';

describe('formatDropPercent', () => {
  it('prints the API’s field as a percentage, without dividing anything', () => {
    // 100000 / 1000 and 250 / 1000, both already done by the API (non-negotiable 9).
    expect(formatDropPercent(100)).toBe('100%');
    expect(formatDropPercent(0.25)).toBe('0.25%');
  });

  it('keeps the rarest tail of the table off zero', () => {
    // Two fraction digits would round a chance of 6 down to a flat `0%`.
    expect(formatDropPercent(0.006)).toBe('0.006%');
  });
});

describe('itemAttrLabel', () => {
  it('names an absorption in the game’s words, the way the planner does', () => {
    expect(itemAttrLabel('absorb.earth')).toBe('Protect Earth');
    expect(itemAttrLabel('absorb.physical')).toBe('Protect Physical');
  });

  it('names the five skills', () => {
    expect(itemAttrLabel('skills.magic')).toBe('Magic Level');
    expect(itemAttrLabel('skills.melee')).toBe('Melee');
    expect(itemAttrLabel('skills.distance')).toBe('Distance');
    expect(itemAttrLabel('skills.fist')).toBe('Fist');
    expect(itemAttrLabel('skills.shielding')).toBe('Shielding');
  });

  it('names the bonus and element keys', () => {
    expect(itemAttrLabel('bonus.critDmg')).toBe('Crit Damage');
    expect(itemAttrLabel('element.atk')).toBe('Elemental Attack');
  });

  it('falls back to the raw key rather than guessing at an unmapped one', () => {
    expect(itemAttrLabel('bonus.somethingNew')).toBe('bonus.somethingNew');
  });
});

describe('formatItemAttrValue', () => {
  it('reads an absorption as a percentage', () => {
    expect(formatItemAttrValue('absorb.earth', 7)).toBe('+7%');
  });

  it('reads a skill as flat levels, never a percentage', () => {
    expect(formatItemAttrValue('skills.magic', 3)).toBe('+3');
    expect(formatItemAttrValue('element.atk', 175)).toBe('+175');
  });

  it('keeps the sign, so a vulnerability cannot read as a resistance', () => {
    // `absorb.holy` reaches -50 and `skills.shielding` -10 in the seeded catalog.
    expect(formatItemAttrValue('absorb.holy', -50)).toBe('-50%');
    expect(formatItemAttrValue('skills.shielding', -10)).toBe('-10');
  });

  it('leaves an unmapped key unitless rather than assuming a percentage', () => {
    expect(formatItemAttrValue('bonus.somethingNew', 4)).toBe('+4');
  });
});
