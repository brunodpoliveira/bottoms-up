import { describe, expect, it } from 'vitest';
import { checkContent } from '../src/content/check.ts';
import { loadAndCheckContent } from '../tools/content.ts';

const glass = { id: 'shot', name: 'Shot', capacityTenthsMl: 600 };
const vodka = { id: 'vodka', name: 'Vodka', kind: 'spirit', abvPermille: 400, flowTenthsMlPerSec: 200, priceCentsPerLitre: 2000 };
const recipe = {
  id: 'vodka-shot', name: 'Vodka Shot', glassId: 'shot', iceScoops: 0,
  ingredients: [{ ingredientId: 'vodka', amountTenthsMl: 444 }], method: 'build', garnishId: null, priceCents: 500,
};

describe('content check', () => {
  it('passes the content files in the repo', () => {
    expect(loadAndCheckContent().problems).toEqual([]);
  });

  it('passes a valid bundle', () => {
    expect(checkContent({ glasses: [glass], ingredients: [vodka], garnishes: [], recipes: [recipe] }).problems).toEqual([]);
  });

  it('finds an unknown reference', () => {
    const bad = { ...recipe, glassId: 'pint' };
    const { problems } = checkContent({ glasses: [glass], ingredients: [vodka], garnishes: [], recipes: [bad] });
    expect(problems.map((p) => p.message)).toContain('vodka-shot: unknown glass "pint"');
  });

  it('finds a recipe that does not fit its glass', () => {
    const big = { ...recipe, ingredients: [{ ingredientId: 'vodka', amountTenthsMl: 700 }] };
    const { problems } = checkContent({ glasses: [glass], ingredients: [vodka], garnishes: [], recipes: [big] });
    expect(problems[0]?.message).toMatch(/holds 60 ml/);
  });

  it('finds a duplicate id and a bad id', () => {
    const { problems } = checkContent({ glasses: [glass, glass], ingredients: [{ ...vodka, id: 'Vodka' }], garnishes: [], recipes: [] });
    expect(problems.map((p) => p.file).sort()).toEqual(['glasses.json', 'ingredients.json']);
  });

  it('refuses a float amount', () => {
    const float = { ...recipe, ingredients: [{ ingredientId: 'vodka', amountTenthsMl: 44.4 }] };
    expect(checkContent({ glasses: [glass], ingredients: [vodka], garnishes: [], recipes: [float] }).problems).not.toEqual([]);
  });
});
