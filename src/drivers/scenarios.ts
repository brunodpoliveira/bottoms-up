// The scenario table. `pnpm bu run <name>` runs one of these headless.

import { TICK_HZ } from '../core/index.ts';
import type { Driver } from './driver.ts';
import { idleDriver } from './idle.ts';

export interface Scenario {
  readonly name: string;
  readonly description: string;
  readonly ticks: number;
  readonly driver: Driver;
}

export const SCENARIOS: readonly Scenario[] = [
  {
    name: 'idle',
    description: 'M0: the empty core runs 10 s with no commands. Proves the harness.',
    ticks: 10 * TICK_HZ,
    driver: idleDriver,
  },
];

export function findScenario(name: string): Scenario {
  const scenario = SCENARIOS.find((s) => s.name === name);
  if (!scenario) {
    throw new Error(`unknown scenario "${name}". Known: ${SCENARIOS.map((s) => s.name).join(', ')}`);
  }
  return scenario;
}
