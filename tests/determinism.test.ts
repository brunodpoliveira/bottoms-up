// The same inputs and seed always give the same state hash (ARCHITECTURE.md, section 2).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findScenario, runScenario } from '../src/drivers/index.ts';
import { computeGoldenHashes, GOLDEN_FILE } from '../tools/bu.ts';
import { loadContext } from '../tools/content.ts';

const ctx = loadContext();

describe('determinism', () => {
  it('matches the stored golden hashes', () => {
    const stored = JSON.parse(readFileSync(GOLDEN_FILE, 'utf8')) as Record<string, string>;
    // To change a stored hash on purpose: pnpm bu hashes --write, and give the reason in the commit message.
    expect(computeGoldenHashes()).toEqual(stored);
  });

  it('gives the same hash for the same seed twice', () => {
    const idle = findScenario('idle');
    expect(runScenario(idle, 42, { ctx }).hash).toBe(runScenario(idle, 42, { ctx }).hash);
  });

  it('gives different hashes for different seeds', () => {
    const idle = findScenario('idle');
    expect(runScenario(idle, 1, { ctx }).hash).not.toBe(runScenario(idle, 2, { ctx }).hash);
  });

  it('replays the recorded inputs to the same hash', () => {
    const idle = findScenario('idle');
    const first = runScenario(idle, 9, { ctx });
    expect(runScenario(idle, 9, { ctx, replay: first.inputs }).hash).toBe(first.hash);
  });
});
