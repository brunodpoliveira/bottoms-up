// The core entry points: create, step, snapshot.
// `step` copies the state, applies the commands of this tick, then runs the tick systems in a fixed order.
// Lead-owned skeleton (M2 contract). The tasks fill in station.ts, grading.ts, customers.ts, serve.ts and shift.ts.

import type { GameEvent } from './contracts/events.ts';
import { GRADES, type Command, type GameConfig, type GameState, type Grade, type StepContext, type StepResult } from './contracts/types.ts';
import { cleanSpot, customersTick } from './customers.ts';
import { reject } from './emit.ts';
import { createRng } from './rng.ts';
import { serve } from './serve.ts';
import { shiftTick } from './shift.ts';
import { stationCommand, stationTick } from './station.ts';

export function createGame(config: GameConfig, ctx: StepContext): GameState {
  const rules = ctx.content.rules;
  return {
    version: 2,
    seed: config.seed,
    tick: 0,
    rng: createRng(config.seed),
    phase: 'open',
    cashCents: 0,
    nextCustomerId: 1,
    nextArrivalTick: rules.shift.firstArrivalTick,
    spots: Array.from({ length: rules.shift.spots }, () => ({ customerId: null, dirty: false })),
    customers: [],
    station: { glassId: null, iceScoops: 0, contents: [], methods: [], garnishIds: [] },
    pour: null,
    drip: null,
    busyUntilTick: 0,
    stats: {
      served: 0,
      grades: Object.fromEntries(GRADES.map((g) => [g, 0])) as Record<Grade, number>,
      revenueCents: 0,
      tipsCents: 0,
      spillCents: 0,
      wasteCents: 0,
      cleaningCents: 0,
      comps: 0,
      walkouts: 0,
      incidents: 0,
      refused: 0,
    },
  };
}

/** A deep copy of the state. The caller may keep it. */
export function snapshot(state: GameState): GameState {
  return structuredClone(state);
}

function applyCommand(state: GameState, command: Command, ctx: StepContext, events: GameEvent[]): void {
  if (command.kind === 'noop') return;
  if (state.phase === 'closed') {
    reject(state, events, command.kind, 'shift_closed');
    return;
  }
  if (state.tick < state.busyUntilTick) {
    reject(state, events, command.kind, 'busy');
    return;
  }
  switch (command.kind) {
    case 'serve':
      serve(state, command.customerId, command.comp, ctx, events);
      return;
    case 'clean_spot':
      cleanSpot(state, command.spot, ctx, events);
      return;
    default:
      stationCommand(state, command, ctx, events);
  }
}

/** Apply the commands of this tick, then advance one tick. Returns a new state. */
export function step(state: GameState, commands: readonly Command[], ctx: StepContext): StepResult {
  const next = snapshot(state);
  const events: GameEvent[] = [];
  for (const command of commands) applyCommand(next, command, ctx, events);
  if (next.phase !== 'closed') {
    stationTick(next, ctx, events);
    customersTick(next, ctx, events);
  }
  shiftTick(next, ctx, events);
  next.tick += 1;
  return { state: next, events };
}

export function runStarted(state: GameState, scenario: string): GameEvent {
  return { time: state.tick, name: 'run_started', detail: { scenario, seed: state.seed } };
}

export function runFinished(state: GameState, summary: Record<string, unknown>): GameEvent {
  return { time: state.tick, name: 'run_finished', detail: summary };
}
