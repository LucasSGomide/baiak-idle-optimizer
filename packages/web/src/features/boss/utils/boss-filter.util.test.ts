import { describe, expect, it } from 'vitest';

import { aBoss, aLonelyBoss } from '../mocks/boss.mock';
import { EMPTY_QUERY, selectBosses } from './boss-filter.util';

function makeSut() {
  // Oberon resists ice, is neutral to fire; Shadowpelt is soft to fire and neutral to ice.
  const oberon = aBoss({
    resists: [
      { element: 'physical', value: 0 },
      { element: 'energy', value: 0 },
      { element: 'earth', value: 0 },
      { element: 'fire', value: 0 },
      { element: 'ice', value: 30 },
      { element: 'holy', value: 0 },
      { element: 'death', value: 0 },
    ],
  });
  const shadowpelt = aLonelyBoss({
    resists: [
      { element: 'physical', value: 0 },
      { element: 'energy', value: 0 },
      { element: 'earth', value: 0 },
      { element: 'fire', value: -25 },
      { element: 'ice', value: 0 },
      { element: 'holy', value: 0 },
      { element: 'death', value: 0 },
    ],
  });

  return { sut: selectBosses, bosses: [shadowpelt, oberon] };
}

const names = (bosses: { name: string }[]) => bosses.map((boss) => boss.name);

describe('selectBosses', () => {
  it('returns the catalog untouched with an empty query', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, EMPTY_QUERY))).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('matches a partial boss name case-insensitively', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, { ...EMPTY_QUERY, search: 'OBER' }))).toEqual(['Grand Master Oberon']);
  });

  it('matches an item deep in the loot list, past the drops a card shows', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, { ...EMPTY_QUERY, search: 'gold coin' }))).toEqual([
      'Grand Master Oberon',
    ]);
  });

  it('narrows to bosses dealing an element, and to either of two', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, { ...EMPTY_QUERY, deals: ['death'] }))).toEqual(['Shadowpelt']);
    expect(names(sut(bosses, { ...EMPTY_QUERY, deals: ['death', 'holy'] }))).toEqual([
      'Shadowpelt',
      'Grand Master Oberon',
    ]);
  });

  it('orders by resistance least resistant first, keeping every boss', () => {
    const { sut, bosses } = makeSut();

    const byFire = sut(bosses, { ...EMPTY_QUERY, sortElements: ['fire'] });

    expect(names(byFire)).toEqual(['Shadowpelt', 'Grand Master Oberon']);
    expect(byFire).toHaveLength(2);
  });

  it('keeps a boss that resists the sorted element, ordered after the soft ones', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, { ...EMPTY_QUERY, sortElements: ['ice'] }))).toEqual([
      'Shadowpelt',
      'Grand Master Oberon',
    ]);
  });

  it('reverses the order on the direction toggle', () => {
    const { sut, bosses } = makeSut();

    expect(
      names(sut(bosses, { ...EMPTY_QUERY, sortElements: ['fire'], isDescending: true })),
    ).toEqual(['Grand Master Oberon', 'Shadowpelt']);
  });

  it('breaks a resist tie by level ascending, whichever direction is picked', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, { ...EMPTY_QUERY, sortElements: ['holy'] }))).toEqual([
      'Shadowpelt',
      'Grand Master Oberon',
    ]);
    expect(
      names(sut(bosses, { ...EMPTY_QUERY, sortElements: ['holy'], isDescending: true })),
    ).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('ranks a boss by its lowest resist among several picked elements, not by their total', () => {
    // Oberon is mildly soft to both; Shadowpelt is very soft to fire and resists ice hard. A sum
    // would put Oberon first (−20 against +10); the lowest-resist rule puts Shadowpelt first,
    // because −30 is the hit an attacker holding both elements would actually land.
    const oberon = aBoss({
      resists: [
        { element: 'fire', value: -10 },
        { element: 'ice', value: -10 },
      ],
    });
    const shadowpelt = aLonelyBoss({
      resists: [
        { element: 'fire', value: -30 },
        { element: 'ice', value: 40 },
      ],
    });

    const ordered = selectBosses([oberon, shadowpelt], {
      ...EMPTY_QUERY,
      sortElements: ['fire', 'ice'],
    });

    expect(names(ordered)).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('returns nothing for a search that matches nothing, rather than everything', () => {
    const { sut, bosses } = makeSut();

    expect(sut(bosses, { ...EMPTY_QUERY, search: 'no such boss' })).toEqual([]);
  });
});
