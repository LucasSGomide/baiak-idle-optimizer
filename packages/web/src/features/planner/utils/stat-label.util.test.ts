import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { formatEffect, statLabel, uncertaintyLabel } from './stat-label.util';

describe('statLabel', () => {
  it.each([
    ['atkPct', 'Weapon Attack'],
    ['critChance', 'Crit Chance'],
    ['critDmg', 'Crit Damage'],
    ['attackSpeedPct', 'Attack Speed'],
    ['spellDmgPct', 'Spell Damage'],
    ['hpPct', 'Max HP'],
    ['manaPct', 'Max Mana'],
    ['mpRegenPct', 'MP Regen'],
    ['lifeLeech', 'Life Leech'],
    ['expPct', 'Exp'],
  ])('should give %s the game’s own name', (statKey, expected) => {
    // From `docs/knowledge-base/wiki/01-tiers-raridade.md`, which documents the tables the client displays. The planner
    // and the game should not disagree about what a stat is called.
    expect(statLabel(statKey)).toBe(expected);
  });

  it('should name element damage and absorption the way the game does', () => {
    expect(statLabel('dmg_holy')).toBe('Holy Damage');
    // The game calls absorption "Protect X", not "resistance" — terse, but it is what is on screen.
    expect(statLabel('absorb_fire')).toBe('Protect Fire');
    expect(statLabel('absorb_all')).toBe('Protect All');
  });

  it('should describe a special by what it does, since it has no attribute name', () => {
    // One key covers nodes named differently per vocation — `special_precision` is Double Shot on
    // the Paladin — so the label describes the effect rather than any one node.
    expect(statLabel('special_precision')).toBe('Double shot chance');
    expect(statLabel('special_slash')).toBe('Cleave adjacent targets');
    expect(statLabel('special_gift_of_life')).toBe('Survive a lethal blow');
  });

  it('should fall back to the raw key rather than inventing a name', () => {
    // An unmapped key is a gap in the table; showing it says so instead of guessing at meaning.
    expect(statLabel('some_new_stat')).toBe('some_new_stat');
  });
});

describe('formatEffect', () => {
  it('should mark a percentage stat with a percent sign', () => {
    expect(formatEffect('atkPct', 1.5)).toBe('+1.5% Weapon Attack');
  });

  it('should leave a flat stat unmarked, because it is points rather than percent', () => {
    expect(formatEffect('armorFlat', 6)).toBe('+6 Armor');
    expect(formatEffect('defFlat', 2)).toBe('+2 Defense');
  });

  it('should sign a positive value and leave a negative one alone', () => {
    expect(formatEffect('critChance', 0.5)).toBe('+0.5% Crit Chance');
    expect(formatEffect('critChance', -0.5)).toBe('-0.5% Crit Chance');
  });

  it('should not mark an unmapped key as a percentage it might not be', () => {
    expect(formatEffect('some_new_stat', 3)).toBe('+3 some_new_stat');
  });
});

describe('uncertaintyLabel', () => {
  it('should read a model gap as prose, since it sits inside a sentence', () => {
    expect(uncertaintyLabel('damageModel')).toBe('how stats turn into damage');
    expect(uncertaintyLabel('executeWindowShare')).toBe(
      'how long a target sits under the execute threshold',
    );
  });

  it('should fall through to the stat name when the term names a stat', () => {
    expect(uncertaintyLabel('atkPct')).toBe('Weapon Attack');
  });
});

describe('the labelling rule', () => {
  it('should map names, never derive a number', () => {
    // Comments stripped first, the same way `planner-calculation.architecture.test.ts` does it —
    // prose *about* scoring is not scoring, and greping raw source conflates the two.
    const source = readFileSync(join(__dirname, 'stat-label.util.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');

    // Naming a key is formatting. Scaling, ranking or converting a value would not be
    // (non-negotiable 9), and this file is where that would be tempting to slip in.
    expect(source).not.toMatch(/Math\./);
    expect(source).not.toMatch(/\bscore\b/);
    expect(source).not.toMatch(/\.sort\(/);
  });
});
