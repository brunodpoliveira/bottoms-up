// Customers: arrivals, orders, mood, alcohol, leaving, and cleaning a dirty spot (GDD sections 8 and 9).
// Order in one tick: the arrival roll first, then each customer in the order of `state.customers`.
// For one customer: waiting decay, queasy decay, alcohol clearing, then the decision.

import type { GameEvent } from './contracts/events.ts';
import type { Customer, DrunkLevel, GameState, StepContext } from './contracts/types.ts';
import { emit, reject } from './emit.ts';
import { chance, nextInt } from './rng.ts';

/** Ticks until the next arrival roll when no spot is free. */
const NO_SPOT_RETRY_TICKS = 60;
/** Mood and queasy decay happen once each second. */
const TICKS_PER_SECOND = 60;

type LeaveReason = 'done' | 'angry' | 'sick';

/** One tick of all customers: arrivals, mood decay, alcohol clearing, re-orders, leaving. */
export function customersTick(state: GameState, ctx: StepContext, events: GameEvent[]): void {
  arrivalTick(state, ctx, events);
  // A copy: a customer who leaves is removed from `state.customers` during the loop.
  for (const customer of [...state.customers]) customerTick(state, customer, ctx, events);
}

/** Changes the mood (clamped to 0..100) and emits `mood_changed`. A customer at 0 leaves angry. */
export function changeMood(state: GameState, customer: Customer, delta: number, cause: string, _ctx: StepContext, events: GameEvent[]): void {
  const from = customer.mood;
  const to = Math.min(100, Math.max(0, from + delta));
  if (to !== from) {
    customer.mood = to;
    emit(state, events, 'mood_changed', { customerId: customer.id, from, to, cause });
  }
  if (to === 0 && isPresent(state, customer)) {
    state.stats.walkouts += 1;
    leave(state, customer, 'angry', events);
  }
}

/** Adds pure alcohol to the customer and updates the drunk level. Vomit is an incident. */
export function addAlcohol(state: GameState, customer: Customer, tenthsMl: number, ctx: StepContext, events: GameEvent[]): void {
  customer.alcoholTenthsMl += tenthsMl;
  updateDrunkLevel(state, customer, ctx, events);
}

/** After a served drink: the customer drinks, then decides to order again or leave. */
export function scheduleNextDecision(state: GameState, customer: Customer, ctx: StepContext): void {
  const reorder = ctx.content.rules.reorder;
  customer.order = null;
  customer.nextDecisionTick = state.tick + nextInt(state.rng, reorder.drinkTicksMin, reorder.drinkTicksMax);
}

/** The `clean_spot` command: the player is busy, the spot is clean after `rules.cleaning.ticks`. */
export function cleanSpot(state: GameState, spot: number, ctx: StepContext, events: GameEvent[]): void {
  const target = Number.isInteger(spot) ? state.spots[spot] : undefined;
  if (target === undefined) {
    reject(state, events, 'clean_spot', 'bad_spot');
    return;
  }
  if (!target.dirty) {
    reject(state, events, 'clean_spot', 'spot_clean');
    return;
  }
  const cleaning = ctx.content.rules.cleaning;
  state.busyUntilTick = state.tick + cleaning.ticks;
  target.dirty = false;
  state.stats.cleaningCents += cleaning.costCents;
  state.cashCents -= cleaning.costCents;
  emit(state, events, 'spot_cleaned', { spot });
}

function arrivalTick(state: GameState, ctx: StepContext, events: GameEvent[]): void {
  if (state.phase !== 'open' || state.tick < state.nextArrivalTick) return;
  const { shift, mood } = ctx.content.rules;
  const spot = state.spots.findIndex((s) => s.customerId === null && !s.dirty);
  if (spot === -1) {
    state.nextArrivalTick = state.tick + NO_SPOT_RETRY_TICKS;
    return;
  }
  if (shift.menu.length === 0) {
    state.nextArrivalTick = state.tick + shift.arrivalMinTicks;
    return;
  }
  // The draw order is fixed: mood, recipe, interval.
  const startMood = nextInt(state.rng, mood.startMin, mood.startMax);
  const recipeId = pickRecipe(state, ctx);
  const customer: Customer = {
    id: state.nextCustomerId,
    spot,
    arrivedTick: state.tick,
    mood: startMood,
    order: { recipeId, placedTick: state.tick },
    graceUntilTick: state.tick + mood.graceTicks,
    nextDecisionTick: null,
    compUsed: false,
    alcoholTenthsMl: 0,
    drunkLevel: 'sober',
    drinksServed: 0,
  };
  state.nextCustomerId += 1;
  state.customers.push(customer);
  state.spots[spot]!.customerId = customer.id;
  emit(state, events, 'customer_arrived', { customerId: customer.id, spot });
  emit(state, events, 'order_placed', { customerId: customer.id, recipeId });
  state.nextArrivalTick = state.tick + nextInt(state.rng, shift.arrivalMinTicks, shift.arrivalMaxTicks);
}

function customerTick(state: GameState, customer: Customer, ctx: StepContext, events: GameEvent[]): void {
  const { mood, alcohol } = ctx.content.rules;
  const tick = state.tick;

  if (customer.order !== null && tick > customer.graceUntilTick && (tick - customer.graceUntilTick) % TICKS_PER_SECOND === 0) {
    changeMood(state, customer, -mood.decayPerSecond, 'waiting', ctx, events);
    if (!isPresent(state, customer)) return;
  }

  if (customer.drunkLevel === 'queasy' && tick % TICKS_PER_SECOND === 0) {
    changeMood(state, customer, -mood.queasyDecayPerSecond, 'queasy', ctx, events);
    if (!isPresent(state, customer)) return;
  }

  if (tick % alcohol.clearTicksPerTenthMl === 0 && customer.alcoholTenthsMl > 0) {
    customer.alcoholTenthsMl -= 1;
    updateDrunkLevel(state, customer, ctx, events);
    if (!isPresent(state, customer)) return;
  }

  if (customer.nextDecisionTick !== null && tick === customer.nextDecisionTick) decide(state, customer, ctx, events);
}

/** Order again, or leave with reason `done`. */
function decide(state: GameState, customer: Customer, ctx: StepContext, events: GameEvent[]): void {
  const { reorder, mood, shift } = ctx.content.rules;
  const again =
    state.phase === 'open' &&
    // A queasy customer orders no more drinks (Bruno, round 8).
    customer.drunkLevel !== 'queasy' &&
    customer.mood >= reorder.minMood &&
    shift.menu.length > 0 &&
    chance(state.rng, reorder.chancePermille);
  if (!again) {
    leave(state, customer, 'done', events);
    return;
  }
  const recipeId = pickRecipe(state, ctx);
  customer.order = { recipeId, placedTick: state.tick };
  customer.graceUntilTick = state.tick + mood.graceTicks;
  customer.nextDecisionTick = null;
  emit(state, events, 'order_placed', { customerId: customer.id, recipeId });
}

function pickRecipe(state: GameState, ctx: StepContext): string {
  const menu = ctx.content.rules.shift.menu;
  return menu[nextInt(state.rng, 0, menu.length - 1)]!;
}

/** The highest level whose threshold the alcohol reaches. */
function levelFor(tenthsMl: number, ctx: StepContext): DrunkLevel {
  const a = ctx.content.rules.alcohol;
  if (tenthsMl >= a.vomitTenthsMl) return 'vomit';
  if (tenthsMl >= a.queasyTenthsMl) return 'queasy';
  if (tenthsMl >= a.drunkTenthsMl) return 'drunk';
  if (tenthsMl >= a.tipsyTenthsMl) return 'tipsy';
  return 'sober';
}

function updateDrunkLevel(state: GameState, customer: Customer, ctx: StepContext, events: GameEvent[]): void {
  const from = customer.drunkLevel;
  const to = levelFor(customer.alcoholTenthsMl, ctx);
  if (to === from) return;
  customer.drunkLevel = to;
  emit(state, events, 'drunk_level_changed', { customerId: customer.id, from, to });
  if (to === 'vomit' && isPresent(state, customer)) {
    emit(state, events, 'incident', { customerId: customer.id, kind: 'vomit' });
    state.stats.incidents += 1;
    state.spots[customer.spot]!.dirty = true;
    leave(state, customer, 'sick', events);
  }
}

function isPresent(state: GameState, customer: Customer): boolean {
  return state.customers.includes(customer);
}

function leave(state: GameState, customer: Customer, reason: LeaveReason, events: GameEvent[]): void {
  emit(state, events, 'customer_left', { customerId: customer.id, reason });
  const spot = state.spots[customer.spot];
  if (spot && spot.customerId === customer.id) spot.customerId = null;
  state.customers = state.customers.filter((c) => c !== customer);
}
