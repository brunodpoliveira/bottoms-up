// One shift in the shell: the game state and the recent events. Pure: no DOM, no clock.
// The shell changes the game only through `step` (CLAUDE.md, rule 4).

import { createGame, step, type Command, type GameEvent, type GameState, type StepContext } from '../core/index.ts';
import { bartenderDriver } from '../drivers/index.ts';

/** The shell keeps the events of this many ticks for drawing. */
export const RECENT_TICKS = 600;

export interface SessionOptions {
  readonly seed: number;
  /** The bartender driver plays. Mouse commands are ignored. */
  readonly bot: boolean;
  /** Ticks to step at once at the start. */
  readonly skip: number;
}

export interface Session {
  readonly ctx: StepContext;
  readonly bot: boolean;
  state: GameState;
  /** The events of the last RECENT_TICKS ticks, oldest first. */
  recent: GameEvent[];
}

export function createSession(options: SessionOptions, ctx: StepContext): Session {
  const session: Session = { ctx, bot: options.bot, state: createGame({ seed: options.seed }, ctx), recent: [] };
  for (let i = 0; i < options.skip; i++) advance(session, []);
  return session;
}

/**
 * Steps one tick. A bot session asks the bartender driver and ignores `commands`.
 * Returns the events of this tick.
 */
export function advance(session: Session, commands: readonly Command[]): readonly GameEvent[] {
  const { ctx } = session;
  const input = session.bot ? bartenderDriver.commands(session.state, ctx, []) : commands;
  const result = step(session.state, input, ctx);
  session.state = result.state;
  const recent = session.recent;
  for (const e of result.events) recent.push(e);
  const oldest = session.state.tick - RECENT_TICKS;
  let cut = 0;
  while (cut < recent.length && recent[cut]!.time < oldest) cut++;
  if (cut > 0) recent.splice(0, cut);
  return result.events;
}
