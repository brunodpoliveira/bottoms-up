// The scenario table. `pnpm bu run <name>` runs one of these headless.

import { TICK_HZ } from '../core/index.ts';
import type { Driver } from './driver.ts';
import { bartenderDriver } from './bartender.ts';
import { idleDriver } from './idle.ts';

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
];

export function findScenario(name: string): Scenario {
  const scenario = SCENARIOS.find((s) => s.name === name);
  if (!scenario) {
    throw new Error(`unknown scenario "${name}". Known: ${SCENARIOS.map((s) => s.name).join(', ')}`);
  }
  return scenario;
}
