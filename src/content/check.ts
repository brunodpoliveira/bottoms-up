// content check: schema, unique ids, references, and domain rules.
// Pure: it takes the parsed JSON of each file. tools/content.ts reads the files.

import { z } from 'zod';
import { CONTENT_FILES, ICE_SCOOP_TENTHS_ML, type ContentBundle, type ContentKind } from './schema.ts';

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
    for (const item of result.data) {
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
      const used = liquid + r.iceScoops * ICE_SCOOP_TENTHS_ML;
      if (used > glass.capacityTenthsMl) {
        at(`needs ${used / 10} ml with ice, but the ${glass.id} holds ${glass.capacityTenthsMl / 10} ml`);
      }
    }
  }
  return { bundle: problems.length === 0 ? bundle : null, problems };
}
