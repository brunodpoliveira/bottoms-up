// Lead-only. The Zod schemas of the content files in content/.
// Units: amounts in tenths of a millilitre, money in cents, ABV in permille.

import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'ids are kebab-case');
const posInt = z.number().int().positive();

export const GlassSchema = z.strictObject({
  id,
  name: z.string().min(1),
  capacityTenthsMl: posInt,
});

export const IngredientSchema = z.strictObject({
  id,
  name: z.string().min(1),
  kind: z.enum(['spirit', 'liqueur', 'juice', 'mixer', 'beer', 'wine', 'other']),
  abvPermille: z.number().int().min(0).max(1000),
  flowTenthsMlPerSec: posInt,
  priceCentsPerLitre: z.number().int().min(0),
});

export const GarnishSchema = z.strictObject({
  id,
  name: z.string().min(1),
});

export const RecipeSchema = z.strictObject({
  id,
  name: z.string().min(1),
  glassId: id,
  iceScoops: z.number().int().min(0).max(5),
  ingredients: z.array(z.strictObject({ ingredientId: id, amountTenthsMl: posInt })).min(1),
  method: z.enum(['build', 'stir', 'shake', 'blend']),
  garnishId: id.nullable(),
  priceCents: posInt,
});

export const CONTENT_FILES = {
  glasses: z.array(GlassSchema),
  ingredients: z.array(IngredientSchema),
  garnishes: z.array(GarnishSchema),
  recipes: z.array(RecipeSchema),
} as const;

export type ContentKind = keyof typeof CONTENT_FILES;
export type Glass = z.infer<typeof GlassSchema>;
export type Ingredient = z.infer<typeof IngredientSchema>;
export type Garnish = z.infer<typeof GarnishSchema>;
export type Recipe = z.infer<typeof RecipeSchema>;

export interface ContentBundle {
  glasses: Glass[];
  ingredients: Ingredient[];
  garnishes: Garnish[];
  recipes: Recipe[];
}

/** The space that one ice scoop takes in a glass (GDD section 6): 60 ml. */
export const ICE_SCOOP_TENTHS_ML = 600;
