// Grading of one drink against its recipe (GDD section 7), and its alcohol (GDD section 8.3).
// Both functions are pure. The tuning numbers come from content/rules.json (`grading`).

import type { ContentBundle, Ingredient, Recipe } from '../content/schema.ts';
import type { Grade, GradeResult, Station } from './contracts/types.ts';

/** The ingredient kinds that make the base of a drink. A wrong or missing one is a wrong order. */
const MAIN_KINDS: ReadonlySet<Ingredient['kind']> = new Set(['spirit', 'liqueur', 'beer', 'wine']);

function ingredientOf(content: ContentBundle, id: string): Ingredient {
  const ing = content.ingredients.find((i) => i.id === id);
  if (!ing) throw new Error(`grading: unknown ingredient '${id}'`);
  return ing;
}

/** Poured amount for each ingredient id. An ingredient with 0 tenths is not in the glass. */
function pouredById(station: Station): Map<string, number> {
  const poured = new Map<string, number>();
  for (const c of station.contents) {
    if (c.tenthsMl <= 0) continue;
    poured.set(c.ingredientId, (poured.get(c.ingredientId) ?? 0) + c.tenthsMl);
  }
  return poured;
}

function gradeOf(scorePct: number, content: ContentBundle): Grade {
  const g = content.rules.grading;
  if (scorePct >= g.perfectMinPct) return 'perfect';
  if (scorePct >= g.goodMinPct) return 'good';
  if (scorePct >= g.okMinPct) return 'ok';
  return 'bad';
}

export function gradeDrink(station: Station, recipe: Recipe, content: ContentBundle): GradeResult {
  if (station.glassId === null) return { scorePct: 0, grade: 'wrong', penalties: ['no_glass'] };

  const poured = pouredById(station);
  const inRecipe = new Set(recipe.ingredients.map((r) => r.ingredientId));

  // Rule 2: wrong order.
  const wrong: string[] = [];
  for (const r of recipe.ingredients) {
    if (MAIN_KINDS.has(ingredientOf(content, r.ingredientId).kind) && !poured.has(r.ingredientId)) {
      wrong.push(`missing:${r.ingredientId}`);
    }
  }
  for (const id of poured.keys()) {
    if (!inRecipe.has(id) && MAIN_KINDS.has(ingredientOf(content, id).kind)) wrong.push(`wrong_spirit:${id}`);
  }
  if (wrong.length > 0) return { scorePct: 0, grade: 'wrong', penalties: wrong };

  // Rule 3: amount score.
  let errorSum = 0;
  let targetSum = 0;
  for (const r of recipe.ingredients) {
    errorSum += Math.abs((poured.get(r.ingredientId) ?? 0) - r.amountTenthsMl);
    targetSum += r.amountTenthsMl;
  }
  const amountPct = Math.max(0, 100 - Math.floor((100 * errorSum) / targetSum));

  // Rule 4: penalties.
  const p = content.rules.grading.penaltyPct;
  const penalties: string[] = [];
  let penaltyPct = 0;
  for (const id of poured.keys()) {
    if (!inRecipe.has(id)) {
      penalties.push(`extra:${id}`);
      penaltyPct += p.extraIngredient;
    }
  }
  if (station.glassId !== recipe.glassId) {
    penalties.push('wrong_glass');
    penaltyPct += p.wrongGlass;
  }
  if (recipe.iceScoops > 0 !== station.iceScoops > 0) {
    penalties.push('ice');
    penaltyPct += p.ice;
  }
  if (recipe.method !== 'build' && !station.methods.includes(recipe.method)) {
    penalties.push('method');
    penaltyPct += p.method;
  }
  if (recipe.garnishId !== null && !station.garnishIds.includes(recipe.garnishId)) {
    penalties.push('missing_garnish');
    penaltyPct += p.garnish;
  }

  // Rule 5: clamp and grade.
  const scorePct = Math.min(100, Math.max(0, amountPct - penaltyPct));
  return { scorePct, grade: gradeOf(scorePct, content), penalties };
}

/** Pure alcohol in the glass, in tenths of a millilitre: the sum of amount x ABV, rounded down. */
export function alcoholOf(station: Station, content: ContentBundle): number {
  let sum = 0;
  for (const c of station.contents) sum += c.tenthsMl * ingredientOf(content, c.ingredientId).abvPermille;
  return Math.floor(sum / 1000);
}
