// Customers: arrivals, orders, mood, alcohol, leaving, and cleaning a dirty spot (GDD sections 8 and 9).
// Task 0103 implements this file.

import type { GameEvent } from './contracts/events.ts';
import type { Customer, GameState, StepContext } from './contracts/types.ts';
import { reject } from './emit.ts';

/** One tick of all customers: arrivals, mood decay, alcohol clearing, re-orders, leaving. */
export function customersTick(_state: GameState, _ctx: StepContext, _events: GameEvent[]): void {
  // Task 0103.
}

/** Changes the mood (clamped to 0..100) and emits `mood_changed`. A customer at 0 leaves angry. */
export function changeMood(_state: GameState, _customer: Customer, _delta: number, _cause: string, _ctx: StepContext, _events: GameEvent[]): void {
  throw new Error('changeMood: not implemented (task 0103)');
}

/** Adds pure alcohol to the customer and updates the drunk level. Vomit is an incident. */
export function addAlcohol(_state: GameState, _customer: Customer, _tenthsMl: number, _ctx: StepContext, _events: GameEvent[]): void {
  throw new Error('addAlcohol: not implemented (task 0103)');
}

/** After a served drink: the customer drinks, then decides to order again or leave. */
export function scheduleNextDecision(_state: GameState, _customer: Customer, _ctx: StepContext): void {
  throw new Error('scheduleNextDecision: not implemented (task 0103)');
}

/** The `clean_spot` command: the player is busy, the spot is clean after `rules.cleaning.ticks`. */
export function cleanSpot(state: GameState, _spot: number, _ctx: StepContext, events: GameEvent[]): void {
  reject(state, events, 'clean_spot', 'not_implemented');
}
