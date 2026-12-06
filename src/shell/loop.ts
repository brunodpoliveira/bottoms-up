// The fixed 60 Hz clock of the shell. Pure: the caller gives the frame time.

import { TICK_HZ } from '../core/index.ts';

export const TICK_MS = 1000 / TICK_HZ;
/** The most ticks that one frame steps (CONTRACT section 7). */
export const MAX_TICKS_PER_FRAME = 10;

export interface TicksDue {
  readonly ticks: number;
  /** The time that carries to the next frame. */
  readonly accMs: number;
}

/**
 * The ticks to step in this frame. `accMs` is the time left from the last frame.
 * Above MAX_TICKS_PER_FRAME, the frame steps the cap and drops the rest of the time.
 */
export function ticksDue(accMs: number, dtMs: number): TicksDue {
  const total = Math.max(0, accMs) + Math.max(0, dtMs);
  // A small tolerance, so 2 x 16.7 ms frames that sum to 33.4 ms give 2 ticks and not 1 with a float error.
  const ticks = Math.floor(total / TICK_MS + 1e-9);
  if (ticks > MAX_TICKS_PER_FRAME) return { ticks: MAX_TICKS_PER_FRAME, accMs: 0 };
  return { ticks, accMs: Math.max(0, total - ticks * TICK_MS) };
}
