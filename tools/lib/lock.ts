// A machine-wide lock folder, shared by every worktree. mkdir is atomic.
// A lock whose owner process is dead is taken over.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const MACHINE_LOCKS = join(homedir(), '.cache', 'bottoms-up', 'locks');

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export async function withMachineLock<T>(name: string, fn: () => Promise<T>, waitS = 600): Promise<T> {
  mkdirSync(MACHINE_LOCKS, { recursive: true });
  const dir = join(MACHINE_LOCKS, `${name}.lockdir`);
  const deadline = Date.now() + waitS * 1000;
  let told = false;
  for (;;) {
    try {
      mkdirSync(dir);
      writeFileSync(join(dir, 'pid'), String(process.pid));
      break;
    } catch {
      let owner = Number.NaN;
      try {
        owner = Number(readFileSync(join(dir, 'pid'), 'utf8') || 'NaN');
      } catch {
        // The owner removed the lock, or did not write its pid yet.
      }
      if (!Number.isNaN(owner) && !existsSync(`/proc/${owner}`)) {
        rmSync(dir, { recursive: true, force: true });
        continue;
      }
      if (Date.now() > deadline) throw new Error(`lock "${name}" is still held after ${waitS} s (pid ${owner})`);
      if (!told) console.log(`waiting for the ${name} lock (pid ${owner})`);
      told = true;
      await sleep(1000);
    }
  }
  try {
    return await fn();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
