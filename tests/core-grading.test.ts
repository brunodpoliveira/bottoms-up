import { describe, expect, it } from 'vitest';
import { testBundle } from './helpers/bundle.ts';
import { alcoholOf, gradeDrink } from '../src/core/index.ts';
import type { ContentBundle, Recipe } from '../src/content/schema.ts';
import type { Station } from '../src/core/contracts/types.ts';

const content = testBundle();

function recipe(id: string, bundle: ContentBundle = content): Recipe {
  const r = bundle.recipes.find((x) => x.id === id);
  if (!r) throw new Error(`no recipe ${id}`);
  return r;
}

/** A Screwdriver made exactly to the recipe. Each test changes one part of it. */
function screwdriver(over: Partial<Station> = {}): Station {
  return {
    glassId: 'highball',
    iceScoops: 2,
    contents: [
      { ingredientId: 'vodka', tenthsMl: 444 },
      { ingredientId: 'orange-juice', tenthsMl: 1035 },
    ],
    methods: ['stir'],
    garnishIds: [],
    ...over,
  };
}

describe('gradeDrink: acceptance cases', () => {
  it('grades an exact Screwdriver as perfect at 100', () => {
    expect(gradeDrink(screwdriver(), recipe('screwdriver'), content)).toEqual({ scorePct: 100, grade: 'perfect', penalties: [] });
  });

  it('grades the same Screwdriver with no stir as good at 85', () => {
    expect(gradeDrink(screwdriver({ methods: [] }), recipe('screwdriver'), content)).toEqual({
      scorePct: 85,
      grade: 'good',
      penalties: ['method'],
    });
  });

  it('grades a Tequila Shot poured as 4732 tenths in a pint as bad at 0, and gives 1892 alcohol', () => {
    const st: Station = { glassId: 'pint', iceScoops: 0, contents: [{ ingredientId: 'tequila', tenthsMl: 4732 }], methods: [], garnishIds: [] };
    const res = gradeDrink(st, recipe('tequila-shot'), content);
    expect(res.scorePct).toBe(0);
    expect(res.grade).toBe('bad');
    expect(res.penalties).toEqual(['wrong_glass']);
    expect(alcoholOf(st, content)).toBe(1892);
  });
});

describe('gradeDrink: wrong order (rule 2)', () => {
  it('gives no_glass when the mat is empty', () => {
    const st: Station = { glassId: null, iceScoops: 0, contents: [], methods: [], garnishIds: [] };
    expect(gradeDrink(st, recipe('screwdriver'), content)).toEqual({ scorePct: 0, grade: 'wrong', penalties: ['no_glass'] });
  });

  it('gives missing:<id> when a main ingredient is not in the glass', () => {
    const st = screwdriver({ contents: [{ ingredientId: 'orange-juice', tenthsMl: 1035 }] });
    expect(gradeDrink(st, recipe('screwdriver'), content)).toEqual({ scorePct: 0, grade: 'wrong', penalties: ['missing:vodka'] });
  });

  it('counts a main ingredient with 0 tenths as missing', () => {
    const st = screwdriver({ contents: [{ ingredientId: 'vodka', tenthsMl: 0 }, { ingredientId: 'orange-juice', tenthsMl: 1035 }] });
    expect(gradeDrink(st, recipe('screwdriver'), content).penalties).toEqual(['missing:vodka']);
  });

  it('gives wrong_spirit:<id> for a main ingredient that is not in the recipe', () => {
    const st = screwdriver({
      contents: [
        { ingredientId: 'vodka', tenthsMl: 444 },
        { ingredientId: 'tequila', tenthsMl: 100 },
        { ingredientId: 'orange-juice', tenthsMl: 1035 },
      ],
    });
    expect(gradeDrink(st, recipe('screwdriver'), content)).toEqual({ scorePct: 0, grade: 'wrong', penalties: ['wrong_spirit:tequila'] });
  });

  it('gives both codes when the base spirit is swapped', () => {
    const st = screwdriver({ contents: [{ ingredientId: 'tequila', tenthsMl: 444 }, { ingredientId: 'orange-juice', tenthsMl: 1035 }] });
    expect(gradeDrink(st, recipe('screwdriver'), content).penalties).toEqual(['missing:vodka', 'wrong_spirit:tequila']);
  });

  it('treats liqueur, beer and wine as main ingredients, and juice, mixer and other as not', () => {
    const base = testBundle();
    const extra = [
      { id: 'triple-sec', name: 'Triple Sec', kind: 'liqueur' as const, abvPermille: 300, flowTenthsMlPerSec: 200, priceCentsPerLitre: 1500 },
      { id: 'lager', name: 'Lager', kind: 'beer' as const, abvPermille: 50, flowTenthsMlPerSec: 400, priceCentsPerLitre: 400 },
      { id: 'red-wine', name: 'Red Wine', kind: 'wine' as const, abvPermille: 130, flowTenthsMlPerSec: 300, priceCentsPerLitre: 1000 },
      { id: 'bitters', name: 'Bitters', kind: 'other' as const, abvPermille: 0, flowTenthsMlPerSec: 50, priceCentsPerLitre: 5000 },
    ];
    const bundle = testBundle({ ingredients: [...base.ingredients, ...extra] });
    for (const id of ['triple-sec', 'lager', 'red-wine']) {
      const st = screwdriver({ contents: [...screwdriver().contents, { ingredientId: id, tenthsMl: 10 }] });
      expect(gradeDrink(st, recipe('screwdriver', bundle), bundle)).toMatchObject({ grade: 'wrong', penalties: [`wrong_spirit:${id}`] });
    }
    for (const id of ['cola', 'bitters']) {
      const st = screwdriver({ contents: [...screwdriver().contents, { ingredientId: id, tenthsMl: 10 }] });
      expect(gradeDrink(st, recipe('screwdriver', bundle), bundle).penalties).toEqual([`extra:${id}`]);
    }
  });
});

describe('gradeDrink: amount score (rule 3)', () => {
  it('uses 100 - floor(100 * sum|error| / sum target)', () => {
    // Error 44 + 103 = 147 over 1479: floor(9.93...) = 9, so 91.
    const st = screwdriver({ contents: [{ ingredientId: 'vodka', tenthsMl: 400 }, { ingredientId: 'orange-juice', tenthsMl: 1138 }] });
    expect(gradeDrink(st, recipe('screwdriver'), content)).toEqual({ scorePct: 91, grade: 'good', penalties: [] });
  });

  it('counts a missing non-main ingredient as 0 poured, with no penalty code', () => {
    // Error 1035 over 1479: floor(69.97...) = 69, so 31.
    const st = screwdriver({ contents: [{ ingredientId: 'vodka', tenthsMl: 444 }] });
    expect(gradeDrink(st, recipe('screwdriver'), content)).toEqual({ scorePct: 31, grade: 'bad', penalties: [] });
  });

  it('never goes below 0', () => {
    const st = screwdriver({ contents: [{ ingredientId: 'vodka', tenthsMl: 9000 }, { ingredientId: 'orange-juice', tenthsMl: 9000 }] });
    expect(gradeDrink(st, recipe('screwdriver'), content)).toEqual({ scorePct: 0, grade: 'bad', penalties: [] });
  });

  it('adds split pours of one ingredient together', () => {
    const st = screwdriver({
      contents: [
        { ingredientId: 'vodka', tenthsMl: 200 },
        { ingredientId: 'orange-juice', tenthsMl: 1035 },
        { ingredientId: 'vodka', tenthsMl: 244 },
      ],
    });
    expect(gradeDrink(st, recipe('screwdriver'), content).scorePct).toBe(100);
  });
});

describe('gradeDrink: penalties (rule 4)', () => {
  it('gives extra:<id> for each non-main ingredient that is not in the recipe', () => {
    const st = screwdriver({ contents: [...screwdriver().contents, { ingredientId: 'cola', tenthsMl: 50 }] });
    expect(gradeDrink(st, recipe('screwdriver'), content)).toEqual({ scorePct: 85, grade: 'good', penalties: ['extra:cola'] });
  });

  it('gives extra:<id> one time for each extra ingredient', () => {
    const base = testBundle();
    const bundle = testBundle({
      ingredients: [...base.ingredients, { id: 'soda', name: 'Soda', kind: 'mixer', abvPermille: 0, flowTenthsMlPerSec: 500, priceCentsPerLitre: 100 }],
    });
    const st = screwdriver({ contents: [...screwdriver().contents, { ingredientId: 'cola', tenthsMl: 50 }, { ingredientId: 'soda', tenthsMl: 50 }] });
    expect(gradeDrink(st, recipe('screwdriver', bundle), bundle)).toEqual({ scorePct: 70, grade: 'ok', penalties: ['extra:cola', 'extra:soda'] });
  });

  it('gives wrong_glass for a glass that is not the recipe glass', () => {
    expect(gradeDrink(screwdriver({ glassId: 'pint' }), recipe('screwdriver'), content)).toEqual({
      scorePct: 80,
      grade: 'ok',
      penalties: ['wrong_glass'],
    });
  });

  it('gives ice when the recipe wants ice and the glass has none', () => {
    expect(gradeDrink(screwdriver({ iceScoops: 0 }), recipe('screwdriver'), content)).toEqual({
      scorePct: 90,
      grade: 'good',
      penalties: ['ice'],
    });
  });

  it('gives ice when the glass has ice and the recipe wants none', () => {
    const st: Station = { glassId: 'shot', iceScoops: 1, contents: [{ ingredientId: 'tequila', tenthsMl: 444 }], methods: [], garnishIds: [] };
    expect(gradeDrink(st, recipe('tequila-shot'), content)).toEqual({ scorePct: 90, grade: 'good', penalties: ['ice'] });
  });

  it('gives no ice penalty for a different number of scoops', () => {
    expect(gradeDrink(screwdriver({ iceScoops: 1 }), recipe('screwdriver'), content).penalties).toEqual([]);
  });

  it('gives method when the recipe method is not in the station methods', () => {
    expect(gradeDrink(screwdriver({ methods: ['shake'] }), recipe('screwdriver'), content).penalties).toEqual(['method']);
  });

  it('accepts the recipe method among other methods', () => {
    expect(gradeDrink(screwdriver({ methods: ['shake', 'stir'] }), recipe('screwdriver'), content).penalties).toEqual([]);
  });

  it('gives no method penalty for a build recipe', () => {
    const st: Station = { glassId: 'shot', iceScoops: 0, contents: [{ ingredientId: 'tequila', tenthsMl: 444 }], methods: ['stir'], garnishIds: [] };
    expect(gradeDrink(st, recipe('tequila-shot'), content)).toEqual({ scorePct: 100, grade: 'perfect', penalties: [] });
  });

  it('gives missing_garnish when the recipe garnish is not on the glass', () => {
    const base = testBundle();
    const bundle = testBundle({
      recipes: base.recipes.map((r) => (r.id === 'screwdriver' ? { ...r, garnishId: 'lime-wedge' } : r)),
    });
    expect(gradeDrink(screwdriver(), recipe('screwdriver', bundle), bundle)).toEqual({
      scorePct: 95,
      grade: 'perfect',
      penalties: ['missing_garnish'],
    });
    expect(gradeDrink(screwdriver({ garnishIds: ['lime-wedge'] }), recipe('screwdriver', bundle), bundle).penalties).toEqual([]);
  });

  it('adds all penalties together, in the rule order, and clamps at 0', () => {
    const base = testBundle();
    const bundle = testBundle({
      recipes: base.recipes.map((r) => (r.id === 'screwdriver' ? { ...r, garnishId: 'lime-wedge' } : r)),
    });
    const st = screwdriver({
      glassId: 'pint',
      iceScoops: 0,
      methods: [],
      contents: [{ ingredientId: 'vodka', tenthsMl: 444 }, { ingredientId: 'orange-juice', tenthsMl: 900 }, { ingredientId: 'cola', tenthsMl: 50 }],
    });
    // Amount: error 135 over 1479 = floor(9.12...) = 9, so 91. Penalties 15 + 20 + 10 + 15 + 5 = 65. Score 26.
    expect(gradeDrink(st, recipe('screwdriver', bundle), bundle)).toEqual({
      scorePct: 26,
      grade: 'bad',
      penalties: ['extra:cola', 'wrong_glass', 'ice', 'method', 'missing_garnish'],
    });
    const worse = { ...st, contents: [{ ingredientId: 'vodka', tenthsMl: 444 }, { ingredientId: 'orange-juice', tenthsMl: 400 }, { ingredientId: 'cola', tenthsMl: 50 }] };
    expect(gradeDrink(worse, recipe('screwdriver', bundle), bundle)).toMatchObject({ scorePct: 0, grade: 'bad' });
  });
});

describe('gradeDrink: grade bands (rule 5)', () => {
  // Vary the orange juice to get each amount score. Target sum is 1479.
  function scoreWithJuice(juice: number) {
    return gradeDrink(screwdriver({ contents: [{ ingredientId: 'vodka', tenthsMl: 444 }, { ingredientId: 'orange-juice', tenthsMl: juice }] }), recipe('screwdriver'), content);
  }

  it('puts each boundary score in the right grade', () => {
    const g = content.rules.grading;
    // An error of e tenths gives 100 - floor(100 * e / 1479). Pick e so that the score is exactly each band edge.
    const juiceFor = (pct: number) => 1035 - Math.ceil(((100 - pct) * 1479) / 100);
    const cases: [number, string][] = [
      [g.perfectMinPct, 'perfect'],
      [g.perfectMinPct - 1, 'good'],
      [g.goodMinPct, 'good'],
      [g.goodMinPct - 1, 'ok'],
      [g.okMinPct, 'ok'],
      [g.okMinPct - 1, 'bad'],
    ];
    for (const [pct, grade] of cases) {
      const res = scoreWithJuice(juiceFor(pct));
      expect(res.scorePct).toBe(pct);
      expect(res.grade).toBe(grade);
    }
  });

  it('is pure: the inputs do not change', () => {
    const st = screwdriver({ methods: [] });
    const before = JSON.stringify(st);
    gradeDrink(st, recipe('screwdriver'), content);
    alcoholOf(st, content);
    expect(JSON.stringify(st)).toBe(before);
  });
});

describe('alcoholOf (rule 6)', () => {
  it('gives floor(sum(tenthsMl * abvPermille) / 1000)', () => {
    // 444 * 400 = 177600, juice adds 0. 177600 / 1000 = 177.6, so 177.
    expect(alcoholOf(screwdriver(), content)).toBe(177);
  });

  it('rounds down the sum, not each ingredient', () => {
    const st = screwdriver({ contents: [{ ingredientId: 'vodka', tenthsMl: 3 }, { ingredientId: 'tequila', tenthsMl: 2 }] });
    // 3 * 400 + 2 * 400 = 2000, so 2. Rounding each part first gives 1 + 0 = 1.
    expect(alcoholOf(st, content)).toBe(2);
  });

  it('gives 0 for an empty glass and for no glass', () => {
    expect(alcoholOf({ glassId: 'highball', iceScoops: 0, contents: [], methods: [], garnishIds: [] }, content)).toBe(0);
    expect(alcoholOf({ glassId: null, iceScoops: 0, contents: [], methods: [], garnishIds: [] }, content)).toBe(0);
  });
});
