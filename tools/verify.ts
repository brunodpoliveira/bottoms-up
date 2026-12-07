// pnpm verify [--changed]
// Typecheck, lint (with the import rules), content check, unit tests (with the determinism test),
// and one scenario run for each scenario. Writes runs/<stamp>-verify-<pid>/summary.json.

import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCENARIOS } from '../src/drivers/index.ts';
import { loadAndCheckContent } from './content.ts';
import { applyGates } from './lib/gate.ts';
import { makeRunFolder, writeJson } from './lib/runfolder.ts';
import { runAndRecord, timingJudged } from './lib/scenario-run.ts';

const VERIFY_BUDGET_S = { full: 120, changed: 30 };
/** A step that runs longer than this is hung. It is killed and counts as a failure. */
const STEP_TIMEOUT_MS = 180_000;

interface StepOutcome {
  name: string;
  ok: boolean;
  ms: number;
  detail: string;
}

const changedMode = process.argv.includes('--changed');
applyGates('verify');
const dir = makeRunFolder(changedMode ? 'verify-changed' : 'verify');
const steps: StepOutcome[] = [];
const t0 = performance.now();

function exec(name: string, cmd: string, args: string[]): void {
  const start = performance.now();
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: STEP_TIMEOUT_MS, env: { ...process.env, FORCE_COLOR: '0' } });
  const log = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  writeFileSync(join(dir, `${name}.log`), log);
  const timedOut = r.error?.message.includes('ETIMEDOUT') ?? false;
  const ok = r.status === 0;
  const detail = timedOut ? `killed after ${STEP_TIMEOUT_MS / 1000} s` : ok ? '' : `exit ${r.status}, see ${name}.log`;
  steps.push({ name, ok, ms: Math.round(performance.now() - start), detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${Math.round(performance.now() - start)} ms)${detail ? `: ${detail}` : ''}`);
}

function inline(name: string, fn: () => string | null): void {
  const start = performance.now();
  let detail: string | null;
  try {
    detail = fn();
  } catch (err) {
    detail = `error: ${(err as Error).message}`;
  }
  steps.push({ name, ok: detail === null, ms: Math.round(performance.now() - start), detail: detail ?? '' });
  console.log(`${detail === null ? 'ok  ' : 'FAIL'} ${name} (${Math.round(performance.now() - start)} ms)${detail ? `: ${detail}` : ''}`);
}

function changedFiles(): string[] {
  const out = (args: string[]): string[] =>
    spawnSync('git', args, { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
  const files = new Set([...out(['diff', '--name-only', 'HEAD']), ...out(['ls-files', '--others', '--exclude-standard'])]);
  return [...files].filter((f) => /\.(ts|js)$/.test(f) && existsSync(f));
}

const bin = (name: string): string => join('node_modules', '.bin', name);

exec('typecheck', bin('tsc'), ['--noEmit']);

if (changedMode) {
  const files = changedFiles();
  if (files.length > 0) exec('lint', bin('eslint'), ['--max-warnings', '0', ...files]);
  else steps.push({ name: 'lint', ok: true, ms: 0, detail: 'no changed files' });
} else {
  exec('lint', bin('eslint'), ['--max-warnings', '0', '.']);
}

inline('content-check', () => {
  const { problems } = loadAndCheckContent();
  return problems.length === 0 ? null : problems.map((p) => `${p.file}: ${p.message}`).join(' | ');
});

exec('unit-tests', bin('vitest'), changedMode ? ['run', '--changed', 'HEAD'] : ['run']);

const scenarioRuns: string[] = [];
for (const scenario of SCENARIOS) {
  inline(`scenario:${scenario.name}`, () => {
    const { dir: runDir, clean } = runAndRecord(scenario.name, [1], dir);
    scenarioRuns.push(runDir);
    return clean ? null : `DIRTY, see ${runDir}`;
  });
}

const totalS = (performance.now() - t0) / 1000;
const budget = changedMode ? VERIFY_BUDGET_S.changed : VERIFY_BUDGET_S.full;
const failures = steps.filter((s) => !s.ok).map((s) => `${s.name}: ${s.detail}`);
// Under a load above the core count, other jobs set the time (0301: 142 s at load 12.4, 75 s on a quieter PC).
const budgetJudged = timingJudged();
if (budgetJudged && totalS > budget) failures.push(`verify took ${totalS.toFixed(1)} s, over the ${budget} s budget`);
const clean = failures.length === 0;

writeJson(join(dir, 'summary.json'), {
  clean, mode: changedMode ? 'verify-changed' : 'verify', seconds: Number(totalS.toFixed(1)),
  budgetS: budget, budgetJudged, steps, scenarioRuns, failures,
});
console.log(`${clean ? 'CLEAN' : 'DIRTY'} ${dir} (${totalS.toFixed(1)} s)`);
process.exitCode = clean ? 0 : 1;
