import { describe, expect, it } from 'vitest';
import { MAX_TICKS_PER_FRAME, TICK_MS, ticksDue } from '../src/shell/loop.ts';

describe('ticksDue', () => {
  it('gives 1 tick for 16.7 ms', () => {
    expect(ticksDue(0, 16.7).ticks).toBe(1);
  });

  it('gives 2 ticks for 33.4 ms', () => {
    expect(ticksDue(0, 33.4).ticks).toBe(2);
  });

  it('gives 10 ticks for 1000 ms and drops the rest', () => {
    const due = ticksDue(0, 1000);
    expect(due.ticks).toBe(MAX_TICKS_PER_FRAME);
    expect(MAX_TICKS_PER_FRAME).toBe(10);
    expect(due.accMs).toBe(0);
    // The dropped time does not come back in the next frame.
    expect(ticksDue(due.accMs, 0).ticks).toBe(0);
  });

  it('carries the remainder to the next frame', () => {
    const first = ticksDue(0, 10);
    expect(first.ticks).toBe(0);
    expect(first.accMs).toBeCloseTo(10, 9);
    const second = ticksDue(first.accMs, 10);
    expect(second.ticks).toBe(1);
    expect(second.accMs).toBeCloseTo(20 - TICK_MS, 9);
  });

  it('keeps 60 ticks for each second at 60 fps and at 144 fps', () => {
    for (const fps of [60, 144]) {
      let acc = 0;
      let ticks = 0;
      for (let i = 0; i < fps * 10; i++) {
        const due = ticksDue(acc, 1000 / fps);
        acc = due.accMs;
        ticks += due.ticks;
      }
      expect(Math.abs(ticks - 600)).toBeLessThanOrEqual(1);
    }
  });

  it('gives no ticks for a negative frame time', () => {
    expect(ticksDue(0, -5)).toEqual({ ticks: 0, accMs: 0 });
  });
});
