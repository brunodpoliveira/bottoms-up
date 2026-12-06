// The structural driver: a bot bartender that plays a whole shift (task 0106).
// It keeps no memory. Each tick it reads the state and gives at most one command, like a player with one hand.
// It sends only player commands and cheats in no way, so it adds no `driver_assist` event.

import type { Recipe } from '../content/schema.ts';
import type { Command, Customer, GameState, PourState, StepContext } from '../core/index.ts';
import type { Driver } from './driver.ts';

function recipeOf(ctx: StepContext, id: string): Recipe | undefined {
  return ctx.content.recipes.find((r) => r.id === id);
}

/** True when the glass on the mat can still become this recipe. */
function fits(state: GameState, recipe: Recipe): boolean {
  const st = state.station;
  if (st.glassId !== recipe.glassId) return false;
  if (st.iceScoops > recipe.iceScoops) return false;
  const inRecipe = (id: string): boolean => recipe.ingredients.some((i) => i.ingredientId === id);
  if (!st.contents.every((c) => inRecipe(c.ingredientId))) return false;
  if (state.pour && !inRecipe(state.pour.ingredientId)) return false;
  if (!st.methods.every((m) => m === recipe.method)) return false;
  return st.garnishIds.every((g) => g === recipe.garnishId);
}

/** Customers with an open order, the oldest order first. */
function openOrders(state: GameState): Customer[] {
  return state.customers
    .filter((c) => c.order !== null)
    .sort((a, b) => a.order!.placedTick - b.order!.placedTick || a.id - b.id);
}

/**
 * The amount of the pour after this tick if the driver does not stop it.
 * The same formula as `stationTick` in the core.
 */
function nextPoured(state: GameState, pour: PourState, ctx: StepContext): number {
  const e = state.tick - pour.startTick - ctx.content.rules.pour.startDelayTicks;
  if (e <= 0) return pour.pouredTenthsMl;
  const rate = ctx.content.ingredients.find((i) => i.id === pour.ingredientId)?.flowTenthsMlPerSec ?? 0;
  return Math.floor((e * rate) / 60);
}

/** The next command, or null to wait. */
function nextCommand(state: GameState, ctx: StepContext): Command | null {
  if (state.phase === 'closed' || state.tick < state.busyUntilTick) return null;
  const st = state.station;
  const orders = openOrders(state);

  if (st.glassId === null) {
    // No new customer sits at a dirty spot. After last call no new customer comes, so cleaning has no use.
    const dirty = state.spots.findIndex((s) => s.dirty);
    if (dirty !== -1 && state.phase === 'open') return { kind: 'clean_spot', spot: dirty };
    const first = orders[0];
    const recipe = first ? recipeOf(ctx, first.order!.recipeId) : undefined;
    return recipe ? { kind: 'place_glass', glassId: recipe.glassId } : null;
  }

  // The oldest open order that the glass on the mat can still become.
  // When the customer of this drink leaves, the drink goes to the next customer with the same recipe.
  let target: Customer | undefined;
  let recipe: Recipe | undefined;
  for (const customer of orders) {
    const r = recipeOf(ctx, customer.order!.recipeId);
    if (r && fits(state, r)) {
      target = customer;
      recipe = r;
      break;
    }
  }
  if (!target || !recipe) return { kind: 'dump' };

  const pour = state.pour;
  if (pour) {
    const amount = recipe.ingredients.find((i) => i.ingredientId === pour.ingredientId)!.amountTenthsMl;
    // Stop at the target minus the drip. Keep the pour while one more tick does not pass the goal
    // (this includes the start delay), or while it passes the goal by less than it misses now.
    const goal = amount - ctx.content.rules.pour.dripTenthsMl;
    const now = pour.pouredTenthsMl;
    const next = nextPoured(state, pour, ctx);
    const keep = now < goal && (next <= goal || next - goal < goal - now);
    return keep ? null : { kind: 'pour_stop' };
  }
  // Wait for the drip to end, so that all of the drip goes into the glass.
  if (state.drip) return null;

  if (st.iceScoops < recipe.iceScoops) return { kind: 'add_ice' };
  const nextIngredient = recipe.ingredients.find((i) => !st.contents.some((c) => c.ingredientId === i.ingredientId));
  if (nextIngredient) return { kind: 'pour_start', ingredientId: nextIngredient.ingredientId };
  if (recipe.method !== 'build' && !st.methods.includes(recipe.method)) return { kind: 'do_method', method: recipe.method };
  if (recipe.garnishId !== null && !st.garnishIds.includes(recipe.garnishId)) {
    return { kind: 'add_garnish', garnishId: recipe.garnishId };
  }
  return { kind: 'serve', customerId: target.id, comp: false };
}

/** Makes the drink of the oldest open order, step by step, and serves it. */
export const bartenderDriver: Driver = {
  name: 'bartender',
  structural: true,
  commands(state, ctx) {
    const command = nextCommand(state, ctx);
    return command ? [command] : [];
  },
};
