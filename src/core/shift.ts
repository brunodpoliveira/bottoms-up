// The shift clock: last call and closing (GDD section 9), and the bar clock for the shell.

import type { GameEvent } from './contracts/events.ts';
import type { GameState, StepContext } from './contracts/types.ts';
import { TICK_HZ } from './contracts/types.ts';
import { emit } from './emit.ts';

const MINUTES_PER_DAY = 1440;

/**
 * Runs at the end of each tick, before `tick` goes up.
 * Last call at `lastCallTick`. Phase `closed` and `shift_ended` at the last tick, `lengthTicks - 1`.
 */
export function shiftTick(state: GameState, ctx: StepContext, events: GameEvent[]): void {
  const shift = ctx.content.rules.shift;
  if (state.tick === shift.lastCallTick && state.phase === 'open') {
    state.phase = 'last_call';
    emit(state, events, 'last_call', { tick: state.tick });
  }
  if (state.tick === shift.lengthTicks - 1 && state.phase !== 'closed') {
    state.phase = 'closed';
    const s = state.stats;
    emit(state, events, 'shift_ended', {
      cashCents: state.cashCents,
      revenueCents: s.revenueCents,
      tipsCents: s.tipsCents,
      served: s.served,
      grades: { ...s.grades },
      walkouts: s.walkouts,
      refused: s.refused,
      incidents: s.incidents,
      spillCents: s.spillCents,
      wasteCents: s.wasteCents,
      cleaningCents: s.cleaningCents,
      comps: s.comps,
    });
  }
}

/** The bar clock in minutes after midnight (0..1439) at a tick. The shell shows it. */
export function barMinute(tick: number, ctx: StepContext): number {
  const shift = ctx.content.rules.shift;
  return (shift.barOpenMinute + Math.floor(tick / TICK_HZ) * shift.barMinutesPerSecond) % MINUTES_PER_DAY;
}
