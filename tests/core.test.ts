import { describe, expect, it } from 'vitest';
import { testBundle } from './helpers/bundle.ts';
import { chance, createGame, createRng, hashState, nextInt, nextU32, snapshot, stableStringify, step } from '../src/core/index.ts';

describe('rng', () => {
  it('gives the same sequence for the same seed', () => {
    const a = createRng(123);
    const b = createRng(123);
    const seqA = Array.from({ length: 5 }, () => nextU32(a));
    const seqB = Array.from({ length: 5 }, () => nextU32(b));
    expect(seqA).toEqual(seqB);
    expect(new Set(seqA).size).toBe(5);
  });

  it('keeps nextInt inside the range, both ends included', () => {
    const r = createRng(5);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const v = nextInt(r, 3, 6);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(6);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
  });

  it('gives chance(500) about half the time', () => {
    const r = createRng(77);
    let hits = 0;
    for (let i = 0; i < 10000; i++) if (chance(r, 500)) hits++;
    expect(hits).toBeGreaterThan(4800);
    expect(hits).toBeLessThan(5200);
  });

  it('refuses a seed that is not an integer', () => {
    expect(() => createRng(1.5)).toThrow();
  });
});

describe('hash', () => {
  it('does not depend on key order', () => {
    expect(stableStringify({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe(stableStringify({ a: [2, { c: 4, d: 3 }], b: 1 }));
  });

  it('refuses floats in state', () => {
    expect(() => hashState({ amount: 1.5 })).toThrow(/non-integer/);
  });
});

describe('step', () => {
  it('advances one tick and does not change the old state', () => {
    const ctx = { content: testBundle() };
    const s0 = createGame({ seed: 1 }, ctx);
    const before = snapshot(s0);
    const { state: s1, events } = step(s0, [{ kind: 'noop' }], ctx);
    expect(s1.tick).toBe(1);
    expect(s0).toEqual(before);
    expect(events).toEqual([]);
  });
});
