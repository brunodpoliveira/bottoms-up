// content check: schema, unique ids, references, and domain rules.
// Pure: it takes the parsed JSON of each file. tools/content.ts reads the files.

import { z } from 'zod';
import { CONTENT_FILES, type ContentBundle, type ContentKind } from './schema.ts';

export interface ContentProblem {
  readonly file: string;
  readonly message: string;
}

export interface ContentResult {
  readonly bundle: ContentBundle | null;
  readonly problems: readonly ContentProblem[];
}

export function checkContent(raw: Readonly<Record<ContentKind, unknown>>): ContentResult {
  const problems: ContentProblem[] = [];
  const parsed: Partial<ContentBundle> = {};

  for (const kind of Object.keys(CONTENT_FILES) as ContentKind[]) {
    const file = `${kind}.json`;
    const result = CONTENT_FILES[kind].safeParse(raw[kind]);
    if (!result.success) {
      problems.push({ file, message: z.prettifyError(result.error) });
      continue;
    }
    const seen = new Set<string>();
    for (const item of Array.isArray(result.data) ? result.data : []) {
      if (seen.has(item.id)) problems.push({ file, message: `duplicate id "${item.id}"` });
      seen.add(item.id);
    }
    (parsed as Record<string, unknown>)[kind] = result.data;
  }
  if (problems.length > 0) return { bundle: null, problems };

  const bundle = parsed as ContentBundle;
  const glasses = new Map(bundle.glasses.map((g) => [g.id, g]));
  const ingredients = new Set(bundle.ingredients.map((i) => i.id));
  const garnishes = new Set(bundle.garnishes.map((g) => g.id));

  for (const r of bundle.recipes) {
    const at = (message: string): void => {
      problems.push({ file: 'recipes.json', message: `${r.id}: ${message}` });
    };
    const glass = glasses.get(r.glassId);
    if (!glass) at(`unknown glass "${r.glassId}"`);
    for (const ing of r.ingredients) {
      if (!ingredients.has(ing.ingredientId)) at(`unknown ingredient "${ing.ingredientId}"`);
    }
    if (r.garnishId !== null && !garnishes.has(r.garnishId)) at(`unknown garnish "${r.garnishId}"`);
    if (glass) {
      const liquid = r.ingredients.reduce((sum, i) => sum + i.amountTenthsMl, 0);
      const used = liquid + r.iceScoops * bundle.rules.ice.scoopTenthsMl;
      if (used > glass.capacityTenthsMl) {
        at(`needs ${used / 10} ml with ice, but the ${glass.id} holds ${glass.capacityTenthsMl / 10} ml`);
      }
    }
  }
  const rules = bundle.rules;
  const atRules = (message: string): void => {
    problems.push({ file: 'rules.json', message });
  };
  const recipeIds = new Set(bundle.recipes.map((r) => r.id));
  for (const m of rules.shift.menu) if (!recipeIds.has(m)) atRules(`shift.menu: unknown recipe "${m}"`);
  if (new Set(rules.shift.menu).size !== rules.shift.menu.length) atRules('shift.menu: a recipe is listed twice');
  if (rules.shift.lastCallTick >= rules.shift.lengthTicks) atRules('shift.lastCallTick must be before shift.lengthTicks');
  if (rules.shift.arrivalMinTicks > rules.shift.arrivalMaxTicks) atRules('shift.arrivalMinTicks is over arrivalMaxTicks');
  if (rules.reorder.drinkTicksMin > rules.reorder.drinkTicksMax) atRules('reorder.drinkTicksMin is over drinkTicksMax');
  if (rules.mood.startMin > rules.mood.startMax) atRules('mood.startMin is over startMax');
  const g = rules.grading;
  if (!(g.perfectMinPct > g.goodMinPct && g.goodMinPct > g.okMinPct)) atRules('grading: perfectMinPct > goodMinPct > okMinPct is false');
  const a = rules.alcohol;
  if (!(a.tipsyTenthsMl < a.drunkTenthsMl && a.drunkTenthsMl < a.queasyTenthsMl && a.queasyTenthsMl < a.vomitTenthsMl)) {
    atRules('alcohol: the levels must rise: tipsy < drunk < queasy < vomit');
  }
  for (const r of bundle.recipes) {
    if (r.iceScoops > rules.ice.maxScoops) problems.push({ file: 'recipes.json', message: `${r.id}: ${r.iceScoops} ice scoops, the max is ${rules.ice.maxScoops}` });
  }
  const enKeys = Object.keys(bundle.strings.en ?? {}).sort();
  for (const [loc, table] of Object.entries(bundle.strings)) {
    const keys = new Set(Object.keys(table));
    const missing = enKeys.filter((k) => !keys.has(k));
    const extra = [...keys].filter((k) => !enKeys.includes(k));
    if (missing.length > 0) problems.push({ file: 'strings.json', message: `${loc}: missing ${missing.join(', ')}` });
    if (extra.length > 0) problems.push({ file: 'strings.json', message: `${loc}: keys not in en: ${extra.join(', ')}` });
  }
  return { bundle: problems.length === 0 ? bundle : null, problems };
}
