// Loads content/*.json with Vite JSON imports and runs the content check (CONTRACT section 7).

import { checkContent, type ContentResult } from '../content/check.ts';
import garnishes from '../../content/garnishes.json';
import glasses from '../../content/glasses.json';
import ingredients from '../../content/ingredients.json';
import recipes from '../../content/recipes.json';
import rules from '../../content/rules.json';
import strings from '../../content/strings.json';
import { makeText, type Text } from './text.ts';

/** The checked bundle, or null and the problems. */
export function loadContent(): ContentResult {
  return checkContent({ glasses, ingredients, garnishes, recipes, rules, strings });
}

/**
 * The text lookup on the unchecked strings file. Only for the page that shows content problems.
 * A missing key gives `[key]`.
 */
export function rawText(): Text {
  const en = (strings as { en?: unknown }).en;
  const table = typeof en === 'object' && en !== null ? (en as Record<string, string>) : {};
  return makeText({ en: table });
}

/** One line for each problem, for the canvas and `window.__bu.errors`. */
export function problemLines(result: ContentResult): string[] {
  return result.problems.map((p) => `${p.file}: ${p.message}`);
}
