// The shift clock: last call and closing (GDD section 9), and the bar clock for the shell.
// Task 0104 implements this file.

import type { GameEvent } from './contracts/events.ts';
import type { GameState, StepContext } from './contracts/types.ts';

/** Runs at the end of each tick: last call at `lastCallTick`, then `shift_ended` and phase `closed` at `lengthTicks`. */
export function shiftTick(_state: GameState, _ctx: StepContext, _events: GameEvent[]): void {
  // Task 0104.
}

/** The bar clock in minutes after midnight (0..1439) at a tick. The shell shows it. */
export function barMinute(_tick: number, _ctx: StepContext): number {
  throw new Error('barMinute: not implemented (task 0104)');
}
