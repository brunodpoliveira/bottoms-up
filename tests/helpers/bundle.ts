// A small, fixed content bundle for core tests. It does not read content/, except rules.json.
// Core tests use it so they do not break when the content agent changes the real data.

import { readFileSync } from 'node:fs';
import type { ContentBundle, Rules } from '../../src/content/schema.ts';

/** The real rules.json, with an empty menu: no test depends on the real recipes. */
export function testRules(): Rules {
  const rules = JSON.parse(readFileSync('content/rules.json', 'utf8')) as Rules;
  return { ...rules, shift: { ...rules.shift, menu: [] } };
}

/** Screwdriver (highball, ice, stir) and Tequila Shot (shot, no ice), with the GDD amounts in tenths of a ml. */
export function testBundle(overrides: Partial<ContentBundle> = {}): ContentBundle {
  const rules = testRules();
  return {
    glasses: [
      { id: 'shot', name: 'Shot', capacityTenthsMl: 600 },
      { id: 'highball', name: 'Highball', capacityTenthsMl: 3500 },
      { id: 'pint', name: 'Pint', capacityTenthsMl: 5700 },
    ],
    ingredients: [
      { id: 'vodka', name: 'Vodka', kind: 'spirit', abvPermille: 400, flowTenthsMlPerSec: 200, priceCentsPerLitre: 2000 },
      { id: 'tequila', name: 'Tequila', kind: 'spirit', abvPermille: 400, flowTenthsMlPerSec: 200, priceCentsPerLitre: 2500 },
      { id: 'orange-juice', name: 'Orange Juice', kind: 'juice', abvPermille: 0, flowTenthsMlPerSec: 350, priceCentsPerLitre: 300 },
      { id: 'cola', name: 'Cola', kind: 'mixer', abvPermille: 0, flowTenthsMlPerSec: 500, priceCentsPerLitre: 200 },
    ],
    garnishes: [{ id: 'lime-wedge', name: 'Lime wedge' }],
    recipes: [
      {
        id: 'screwdriver', name: 'Screwdriver', glassId: 'highball', iceScoops: 2,
        ingredients: [{ ingredientId: 'vodka', amountTenthsMl: 444 }, { ingredientId: 'orange-juice', amountTenthsMl: 1035 }],
        method: 'stir', garnishId: null, priceCents: 800,
      },
      {
        id: 'tequila-shot', name: 'Tequila Shot', glassId: 'shot', iceScoops: 0,
        ingredients: [{ ingredientId: 'tequila', amountTenthsMl: 444 }],
        method: 'build', garnishId: null, priceCents: 500,
      },
    ],
    rules: { ...rules, shift: { ...rules.shift, menu: ['screwdriver', 'tequila-shot'] } },
    strings: { en: {} },
    ...overrides,
  };
}
