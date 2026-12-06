// The core entry points: create, step, snapshot.
// The core changes state only here (and in the command handlers that M2 adds).

import type { GameEvent } from './contracts/events.ts';
import type { Command, GameConfig, GameState, StepResult } from './contracts/types.ts';
import { createRng } from './rng.ts';

export function createGame(config: GameConfig): GameState {
  return { version: 1, seed: config.seed, tick: 0, rng: createRng(config.seed) };
}

/** A deep copy of the state. The caller may keep it. */
export function snapshot(state: GameState): GameState {
  return structuredClone(state);
}

/** Apply the commands of this tick, then advance one tick. Returns a new state. */
export function step(state: GameState, commands: readonly Command[]): StepResult {
  const next = snapshot(state);
  const events: GameEvent[] = [];
  for (const command of commands) {
    switch (command.kind) {
      case 'noop':
        break;
    }
  }
  next.tick += 1;
  return { state: next, events };
}

export function runStarted(state: GameState, scenario: string): GameEvent {
  return { time: state.tick, name: 'run_started', detail: { scenario, seed: state.seed } };
}

export function runFinished(state: GameState, summary: Record<string, unknown>): GameEvent {
  return { time: state.tick, name: 'run_finished', detail: summary };
}
