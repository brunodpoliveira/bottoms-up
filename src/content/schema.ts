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

const nonNeg = z.number().int().min(0);
const pct = z.number().int().min(0).max(100);
const byGrade = <T extends z.ZodType>(t: T) => z.strictObject({ perfect: t, good: t, ok: t, bad: t, wrong: t });

/** Every tuning number of the first slice (GDD sections 5 to 9). One object, in content/rules.json. */
export const RulesSchema = z.strictObject({
  shift: z.strictObject({
    lengthTicks: posInt,
    lastCallTick: posInt,
    spots: z.number().int().min(1).max(6),
    firstArrivalTick: nonNeg,
    arrivalMinTicks: posInt,
    arrivalMaxTicks: posInt,
    /** The recipes that customers order. */
    menu: z.array(id),
    /** The bar clock at tick 0, in minutes after midnight (21:00 = 1260). */
    barOpenMinute: z.number().int().min(0).max(1439),
    barMinutesPerSecond: posInt,
  }),
  pour: z.strictObject({
    startDelayTicks: nonNeg,
    dripTenthsMl: nonNeg,
    dripTicks: posInt,
  }),
  ice: z.strictObject({
    scoopTenthsMl: posInt,
    maxScoops: posInt,
  }),
  grading: z.strictObject({
    perfectMinPct: pct,
    goodMinPct: pct,
    okMinPct: pct,
    penaltyPct: z.strictObject({
      extraIngredient: pct,
      wrongGlass: pct,
      ice: pct,
      method: pct,
      garnish: pct,
    }),
  }),
  mood: z.strictObject({
    startMin: pct,
    startMax: pct,
    graceTicks: nonNeg,
    decayPerSecond: nonNeg,
    queasyDecayPerSecond: nonNeg,
    deltaByGrade: byGrade(z.number().int().min(-100).max(100)),
    comp: z.number().int().min(0).max(100),
  }),
  tips: z.strictObject({
    ratePctByGrade: byGrade(pct),
    fastTicks: nonNeg,
    fastPct: posInt,
    normalTicks: nonNeg,
    normalPct: posInt,
    slowPct: posInt,
    tipsyBonusPct: nonNeg,
    drunkBonusPct: nonNeg,
  }),
  /** Bruno, round 8: a customer refuses a drink of these grades. No payment, no alcohol, the order stays open. */
  refusal: z.strictObject({
    grades: z.array(z.enum(['perfect', 'good', 'ok', 'bad', 'wrong'])),
    /** True: the bar pays the ingredients of a refused drink as waste. A difficulty module sets it. Default false. */
    wasteCost: z.boolean(),
  }),
  reorder: z.strictObject({
    drinkTicksMin: posInt,
    drinkTicksMax: posInt,
    chancePermille: z.number().int().min(0).max(1000),
    minMood: pct,
  }),
  alcohol: z.strictObject({
    /** Pure alcohol in the body, in tenths of a millilitre, at which each level starts. */
    tipsyTenthsMl: posInt,
    drunkTenthsMl: posInt,
    queasyTenthsMl: posInt,
    vomitTenthsMl: posInt,
    /** The body clears 1 tenth of a millilitre of pure alcohol every this many ticks. */
    clearTicksPerTenthMl: posInt,
  }),
  cleaning: z.strictObject({
    ticks: posInt,
    costCents: nonNeg,
  }),
});

/** A locale name: `en`, `pt-BR`. */
const locale = z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/, 'locales look like en or pt-BR');
/** A text key: `hud.cash`, `book.search`. */
const textKey = z.string().regex(/^[a-z0-9]+([._-][a-z0-9]+)*$/, 'text keys look like hud.cash');

/**
 * All player text of the shell, for each locale (GDD section 12). `en` is required.
 * A value can hold `{name}` slots, for example "Cash: {amount}".
 */
export const StringsSchema = z.record(locale, z.record(textKey, z.string().min(1)))
  .refine((s) => s.en !== undefined, 'the "en" locale is required');

export const CONTENT_FILES = {
  glasses: z.array(GlassSchema),
  ingredients: z.array(IngredientSchema),
  garnishes: z.array(GarnishSchema),
  recipes: z.array(RecipeSchema),
  rules: RulesSchema,
  strings: StringsSchema,
} as const;

export type ContentKind = keyof typeof CONTENT_FILES;
export type Glass = z.infer<typeof GlassSchema>;
export type Ingredient = z.infer<typeof IngredientSchema>;
export type Garnish = z.infer<typeof GarnishSchema>;
export type Recipe = z.infer<typeof RecipeSchema>;
export type Rules = z.infer<typeof RulesSchema>;
export type Strings = z.infer<typeof StringsSchema>;

export interface ContentBundle {
  glasses: Glass[];
  ingredients: Ingredient[];
  garnishes: Garnish[];
  recipes: Recipe[];
  rules: Rules;
  /** Shell text only. The core never reads it. */
  strings: Strings;
}
