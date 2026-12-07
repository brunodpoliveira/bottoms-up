// The scenario table. `pnpm bu run <name>` runs one of these headless.

import { TICK_HZ } from '../core/index.ts';
import type { Driver } from './driver.ts';
import { bartenderDriver } from './bartender.ts';
import { makeHumanDriverFor } from './human.ts';
import { idleDriver } from './idle.ts';

/** A whole shift: the same value as `rules.shift.lengthTicks` (tests/drivers-shift.test.ts checks it). */
const SHIFT_TICKS = 5 * 60 * TICK_HZ;

export interface Scenario {
  readonly name: string;
  readonly description: string;
  readonly ticks: number;
  readonly driver: Driver;
  /**
   * A driver with memory needs a new instance for each run. When set, `runScenario` calls it
   * with the seed and uses its driver instead of `driver` (M4 contract).
   */
  readonly makeDriver?: (seed: number) => Driver;
  /** The seeds of the golden hashes. Default: 1, 2 and 3. Whole shifts use fewer, to keep `verify` short. */
  readonly goldenSeeds?: readonly number[];
}

export const SCENARIOS: readonly Scenario[] = [
  {
    name: 'idle',
    description: 'M0: the empty core runs 10 s with no commands. Proves the harness.',
    ticks: 10 * TICK_HZ,
    driver: idleDriver,
  },
  {
    name: 'shift',
    description: 'M2: the bartender driver plays a whole 5-minute shift with the real content.',
    // The same value as `rules.shift.lengthTicks` in content/rules.json. Drivers never read files,
    // so tests/drivers-shift.test.ts checks that the two values agree.
    ticks: 5 * 60 * TICK_HZ,
    driver: bartenderDriver,
  },
  // M4: the real-input driver plays a whole shift through the mouse mapping of the shell, at 3 skill levels.
  // One golden seed each keeps `verify` short. `runScenario` uses `makeDriver`. `driver` is only a fallback.
  {
    name: 'shift-expert',
    description: 'M4: a simulated expert plays a whole shift through the shell input (fast, exact, no book).',
    ticks: SHIFT_TICKS,
    driver: idleDriver,
    makeDriver: makeHumanDriverFor('expert'),
    goldenSeeds: [1],
  },
  {
    name: 'shift-human',
    description: 'M4: a simulated average player plays a whole shift through the shell input.',
    ticks: SHIFT_TICKS,
    driver: idleDriver,
    makeDriver: makeHumanDriverFor('average'),
    goldenSeeds: [1],
  },
  {
    name: 'shift-novice',
    description: 'M4: a simulated novice plays a whole shift through the shell input (slow, reads the book).',
    ticks: SHIFT_TICKS,
    driver: idleDriver,
    makeDriver: makeHumanDriverFor('novice'),
    goldenSeeds: [1],
  },
];

export function findScenario(name: string): Scenario {
  const scenario = SCENARIOS.find((s) => s.name === name);
  if (!scenario) {
    throw new Error(`unknown scenario "${name}". Known: ${SCENARIOS.map((s) => s.name).join(', ')}`);
  }
  return scenario;
}
