// Machine gates (docs/CONTRACT.md, section 5). Every tool run calls `applyGates` first.

import { readFileSync, statfsSync, writeFileSync } from 'node:fs';

export const MIN_FREE_RAM_GB = 2;
export const MIN_FREE_DISK_GB = 10;

export function freeRamGb(): number {
  const text = readFileSync('/proc/meminfo', 'utf8');
  const kb = Number(/MemAvailable:\s+(\d+)/.exec(text)?.[1] ?? 'NaN');
  return kb / 1024 / 1024;
}

export function freeDiskGb(path = '.'): number {
  const s = statfsSync(path);
  return (s.bavail * s.bsize) / 1024 ** 3;
}

/** Makes this process (and its children) the first out-of-memory victim. */
export function lowerOomPriority(): void {
  try {
    writeFileSync('/proc/self/oom_score_adj', '1000');
  } catch {
    // Not Linux, or not allowed. The gates still apply.
  }
}

/** Refuses the run below the RAM or disk gate. Exits with code 3. */
export function applyGates(what: string): void {
  lowerOomPriority();
  const ram = freeRamGb();
  const disk = freeDiskGb();
  const problems: string[] = [];
  if (ram < MIN_FREE_RAM_GB) problems.push(`free RAM ${ram.toFixed(1)} GB is under ${MIN_FREE_RAM_GB} GB`);
  if (disk < MIN_FREE_DISK_GB) problems.push(`free disk ${disk.toFixed(1)} GB is under ${MIN_FREE_DISK_GB} GB`);
  if (problems.length > 0) {
    console.error(`REFUSED: ${what} did not start. ${problems.join('. ')}.`);
    process.exit(3);
  }
}
