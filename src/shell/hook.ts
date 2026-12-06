// Lead-only. The M3 shell contract: the URL options and the test hook that `bu shots` and `bu perf` read.
// docs/CONTRACT.md, section 7, describes both.

import type { Phase } from '../core/index.ts';

export type Units = 'ml' | 'oz';

/** The options in the page URL. All are optional. */
export interface ShellOptions {
  /** The shift seed. Default: a seed from the clock. */
  readonly seed: number | null;
  /** `bot=1`: the bartender driver plays instead of the mouse. */
  readonly bot: boolean;
  /** `skip=N`: step N ticks at once before the first frame. */
  readonly skip: number;
  /** `pause=1`: the clock stops after the skip. The page shows one fixed state. */
  readonly pause: boolean;
  /** `book=1`: the recipe book is open at the start. */
  readonly book: boolean;
  /** `units=oz|ml`: overrides the saved setting. */
  readonly units: Units | null;
}

const int = (v: string | null): number | null => (v !== null && /^\d{1,9}$/.test(v) ? Number(v) : null);

export function parseShellOptions(search: string): ShellOptions {
  const q = new URLSearchParams(search);
  const units = q.get('units');
  return {
    seed: int(q.get('seed')),
    bot: q.get('bot') === '1',
    skip: int(q.get('skip')) ?? 0,
    pause: q.get('pause') === '1',
    book: q.get('book') === '1',
    units: units === 'oz' || units === 'ml' ? units : null,
  };
}

/** The number of frame times that the hook keeps. */
export const FRAME_SAMPLES = 600;

/**
 * The test hook on `window.__bu`. The shell writes it. Tools only read it.
 * The shell never reads it back to change the game.
 */
export interface ShellHook {
  /** True after the first frame with the URL options applied. Shots wait for it. */
  ready: boolean;
  tick: number;
  phase: Phase | 'loading';
  /** The work time of each frame in ms (input, steps and drawing), the last FRAME_SAMPLES frames. */
  frameMs: number[];
  /** Content problems or errors that the page shows. Empty when all is well. */
  errors: string[];
}

declare global {
  interface Window {
    __bu?: ShellHook;
  }
}

/** Adds one frame time and keeps the last FRAME_SAMPLES. */
export function recordFrame(hook: ShellHook, ms: number): void {
  hook.frameMs.push(ms);
  if (hook.frameMs.length > FRAME_SAMPLES) hook.frameMs.splice(0, hook.frameMs.length - FRAME_SAMPLES);
}
