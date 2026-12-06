// The glass on the mat: glass, ice, pour, drip, spill, methods, garnish, dump (GDD sections 5 and 6).
// Task 0101 implements this file. Until then every station command is rejected and the tick does nothing.

import type { GameEvent } from './contracts/events.ts';
import type { GameState, Station, StationCommand, StepContext } from './contracts/types.ts';
import { reject } from './emit.ts';

/** Applies one station command to the draft state. Rejects a command that is not possible now. */
export function stationCommand(state: GameState, cmd: StationCommand, _ctx: StepContext, events: GameEvent[]): void {
  reject(state, events, cmd.kind, 'not_implemented');
}

/** Advances the pour and the drip by one tick. Liquid above the free space of the glass spills. */
export function stationTick(_state: GameState, _ctx: StepContext, _events: GameEvent[]): void {
  // Task 0101.
}

/**
 * Takes the glass off the mat for `serve`: returns the station as it is and leaves an empty mat.
 * It stops a pour or a drip. Liquid that did not reach the glass yet is lost.
 */
export function takeGlass(_state: GameState): Station {
  throw new Error('takeGlass: not implemented (task 0101)');
}
