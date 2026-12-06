import type { Driver } from './driver.ts';

/** Sends no commands. The M0 scenario uses it to prove the harness on an empty core. */
export const idleDriver: Driver = {
  name: 'idle',
  structural: false,
  commands: () => [],
};
