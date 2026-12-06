// Lead-only. The state, command and config types of the core.

import type { GameEvent } from './events.ts';

/** The core runs at a fixed 60 Hz tick. */
export const TICK_HZ = 60;

/** The seeded generator state. One unsigned 32-bit integer. */
export interface RngState {
  s: number;
}

/**
 * All game state. Integers only: amounts in tenths of a millilitre,
 * money in cents, time in ticks. `hashState` refuses floats.
 */
export interface GameState {
  readonly version: 1;
  readonly seed: number;
  tick: number;
  rng: RngState;
}

/** A player or driver command. M0 has only `noop`. M2 adds the bar commands. */
export type Command = { readonly kind: 'noop' };

/** A command and the tick at which it applies. Replay files store a list of these. */
export interface TimedCommand {
  readonly tick: number;
  readonly command: Command;
}

export interface GameConfig {
  readonly seed: number;
}

export interface StepResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}
