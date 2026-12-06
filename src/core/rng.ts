// The one seeded random generator of the core (mulberry32).
// Every core random number comes from here. Never use Math.random in the core.

import type { RngState } from './contracts/types.ts';

export function createRng(seed: number): RngState {
  if (!Number.isInteger(seed)) throw new Error(`seed must be an integer, got ${seed}`);
  return { s: seed >>> 0 };
}

/** Next unsigned 32-bit integer. Changes `r`. */
export function nextU32(r: RngState): number {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

/** Integer in [min, max], both included. Changes `r`. */
export function nextInt(r: RngState, min: number, max: number): number {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
    throw new Error(`bad range [${min}, ${max}]`);
  }
  const span = max - min + 1;
  return min + (nextU32(r) % span);
}

/** True with a chance of `permille` / 1000. Changes `r`. */
export function chance(r: RngState, permille: number): boolean {
  return nextU32(r) % 1000 < permille;
}
