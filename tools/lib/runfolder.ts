// Run folders (HARNESS.md, section 2): runs/<YYYYMMDD-HHMMSS>-<mode>-<pid>/

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const RUNS_DIR = 'runs';

export interface Summary {
  clean: boolean;
  mode: string;
  failures: string[];
  [key: string]: unknown;
}

function stamp(d = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Makes a run folder. With `parent`, it nests the folder there (verify keeps its scenario runs inside). */
export function makeRunFolder(mode: string, parent?: string): string {
  const dir = parent ? join(parent, mode) : join(RUNS_DIR, `${stamp()}-${mode}-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

export function writeEvents(dir: string, events: readonly unknown[]): void {
  writeFileSync(join(dir, 'events.jsonl'), events.map((e) => JSON.stringify(e)).join('\n') + '\n');
}

export function readSummary(dir: string): Summary {
  return JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8')) as Summary;
}

/** The newest run folder, or the newest of one mode. */
export function latestRun(mode?: string): string | undefined {
  let names: string[];
  try {
    names = readdirSync(RUNS_DIR);
  } catch {
    return undefined;
  }
  const match = names.filter((n) => /^\d{8}-\d{6}-/.test(n) && (!mode || n.split('-')[2] === mode)).sort();
  const last = match.at(-1);
  return last ? join(RUNS_DIR, last) : undefined;
}
