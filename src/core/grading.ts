// Grading of one drink against its recipe (GDD section 7), and its alcohol (GDD section 8.3).
// Task 0102 implements this file. Both functions are pure.

import type { ContentBundle, Recipe } from '../content/schema.ts';
import type { GradeResult, Station } from './contracts/types.ts';

export function gradeDrink(_station: Station, _recipe: Recipe, _content: ContentBundle): GradeResult {
  throw new Error('gradeDrink: not implemented (task 0102)');
}

/** Pure alcohol in the glass, in tenths of a millilitre: the sum of amount x ABV, rounded down. */
export function alcoholOf(_station: Station, _content: ContentBundle): number {
  throw new Error('alcoholOf: not implemented (task 0102)');
}
