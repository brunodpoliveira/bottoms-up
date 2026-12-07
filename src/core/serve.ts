// The `serve` command: grade, mood, alcohol, payment and tip, free drink (GDD sections 7 and 8.2).
// The order of the steps is fixed: grade, refusal, free drink mood, grade mood, payment, alcohol, next decision.

import type { Recipe } from '../content/schema.ts';
import type { GameEvent } from './contracts/events.ts';
import type { Customer, DrunkLevel, GameState, Grade, StepContext } from './contracts/types.ts';
import { addAlcohol, changeMood, scheduleNextDecision } from './customers.ts';
import { emit, reject } from './emit.ts';
import { alcoholOf, gradeDrink } from './grading.ts';
import { contentsCostCents, takeGlass } from './station.ts';

/** The divisor of the tip formula: four factors in percent. */
const TIP_DIVISOR = 100 ** 4;

export function serve(state: GameState, customerId: number, comp: boolean, ctx: StepContext, events: GameEvent[]): void {
  const customer = state.customers.find((c) => c.id === customerId);
  if (customer === undefined) {
    reject(state, events, 'serve', 'no_customer');
    return;
  }
  const order = customer.order;
  if (order === null) {
    reject(state, events, 'serve', 'no_order');
    return;
  }
  if (state.station.glassId === null) {
    reject(state, events, 'serve', 'no_glass');
    return;
  }
  if (comp && customer.compUsed) {
    reject(state, events, 'serve', 'comp_used');
    return;
  }

  const content = ctx.content;
  const rules = content.rules;
  const recipe = recipeOf(ctx, order.recipeId);

  // Step 2: take the glass and grade it.
  const glass = takeGlass(state);
  const result = gradeDrink(glass, recipe, content);
  emit(state, events, 'drink_served', { customerId, recipeId: recipe.id, comp });
  emit(state, events, 'drink_graded', { customerId, scorePct: result.scorePct, grade: result.grade, penalties: result.penalties });
  state.stats.served += 1;
  state.stats.grades[result.grade] += 1;

  // Refusal (Bruno, round 8): the customer pushes back a drink they do not like. They do not pay and do not drink it.
  // The order stays open, the grade still changes the mood, and a free drink stays unspent.
  if (rules.refusal.grades.includes(result.grade)) {
    const wasteCents = rules.refusal.wasteCost ? contentsCostCents(glass.contents, ctx) : 0;
    state.stats.wasteCents += wasteCents;
    state.cashCents -= wasteCents;
    state.stats.refused += 1;
    emit(state, events, 'drink_refused', { customerId, recipeId: recipe.id, grade: result.grade, wasteCents });
    changeMood(state, customer, rules.mood.deltaByGrade[result.grade], 'drink', ctx, events);
    return;
  }

  // Step 3: the free drink.
  if (comp) {
    customer.compUsed = true;
    state.stats.comps += 1;
    changeMood(state, customer, rules.mood.comp, 'comp', ctx, events);
  }

  // Step 4: the grade changes the mood. A customer at mood 0 leaves and does not pay.
  const levelBefore = customer.drunkLevel;
  changeMood(state, customer, rules.mood.deltaByGrade[result.grade], 'drink', ctx, events);
  if (!isPresent(state, customer)) return;

  // Step 5: payment and tip.
  const price = comp ? 0 : recipe.priceCents;
  const tip = tipOf(recipe, result.grade, customer, state.tick - order.placedTick, levelBefore, ctx);
  emit(state, events, 'payment', { customerId, price, tip });
  state.stats.revenueCents += price;
  state.stats.tipsCents += tip;
  state.cashCents += price + tip;

  // Step 6: the alcohol, then the next decision.
  addAlcohol(state, customer, alcoholOf(glass, content), ctx, events);
  if (!isPresent(state, customer)) return;
  customer.drinksServed += 1;
  scheduleNextDecision(state, customer, ctx);
}

/** `floor(price x rate x (50 + mood) x speed x (100 + drunk bonus) / 100^4)`, all factors in percent. */
function tipOf(
  recipe: Recipe,
  grade: Grade,
  customer: Customer,
  waitTicks: number,
  levelBefore: DrunkLevel,
  ctx: StepContext,
): number {
  const tips = ctx.content.rules.tips;
  const ratePct = tips.ratePctByGrade[grade];
  const speedPct = waitTicks <= tips.fastTicks ? tips.fastPct : waitTicks <= tips.normalTicks ? tips.normalPct : tips.slowPct;
  const bonusPct = levelBefore === 'tipsy' ? tips.tipsyBonusPct : levelBefore === 'drunk' ? tips.drunkBonusPct : 0;
  return Math.floor((recipe.priceCents * ratePct * (50 + customer.mood) * speedPct * (100 + bonusPct)) / TIP_DIVISOR);
}

function recipeOf(ctx: StepContext, id: string): Recipe {
  const recipe = ctx.content.recipes.find((r) => r.id === id);
  if (!recipe) throw new Error(`serve: unknown recipe '${id}'`);
  return recipe;
}

function isPresent(state: GameState, customer: Customer): boolean {
  return state.customers.includes(customer);
}
