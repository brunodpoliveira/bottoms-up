// Event helpers. Every core module emits through these, so each event has the current tick.

import type { EventName, GameEvent } from './contracts/events.ts';
import type { CommandKind, GameState } from './contracts/types.ts';

export function emit(state: GameState, events: GameEvent[], name: EventName, detail: Record<string, unknown> = {}): void {
  events.push({ time: state.tick, name, detail });
}

/** A command that the core does not apply. `reason` is a short snake_case code, for example `no_glass`. */
export function reject(state: GameState, events: GameEvent[], kind: CommandKind, reason: string): void {
  emit(state, events, 'command_rejected', { kind, reason });
}
