import type { Command, GameEvent, GameState, StepContext } from '../core/index.ts';

/**
 * A driver sends commands to the core, like a player.
 * A structural driver may cheat. It must log each cheat as a `driver_assist` event.
 */
export interface Driver {
  readonly name: string;
  /** True: this driver may cheat, so its numbers never count as quality numbers. */
  readonly structural: boolean;
  /** The commands for the next tick. `assists` collects `driver_assist` events. */
  commands(state: GameState, ctx: StepContext, assists: GameEvent[]): readonly Command[];
}
