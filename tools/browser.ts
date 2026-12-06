// `bu shots` and `bu perf`: the shell in headless Chrome (docs/CONTRACT.md, section 7).
// Both start a Vite dev server on a free port and take the machine-wide browser lock.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer } from 'vite';
import type { ShellHook } from '../src/shell/hook.ts';
import { applyGates } from './lib/gate.ts';
import { withMachineLock } from './lib/lock.ts';
import { makeRunFolder, writeJson } from './lib/runfolder.ts';
import { percentile, timingJudged } from './lib/scenario-run.ts';

export const FRAME_BUDGET_MS = 16.7;
const VIEWPORT = { width: 1280, height: 720 };
const READY_TIMEOUT_MS = 30_000;

export interface Shot {
  readonly name: string;
  readonly query: string;
}

/** The standard shot set. Every shell task looks at all of them. */
export function standardShots(): Shot[] {
  const rules = JSON.parse(readFileSync('content/rules.json', 'utf8')) as { shift: { lengthTicks: number; lastCallTick: number } };
  const { lengthTicks, lastCallTick } = rules.shift;
  return [
    { name: 'start', query: 'seed=1&pause=1' },
    { name: 'book', query: 'seed=1&pause=1&book=1' },
    { name: 'early', query: 'seed=1&bot=1&skip=1200&pause=1' },
    // 0203 lead request: ticks just after a serve, so the shots show the popups.
    { name: 'early-serve', query: 'seed=1&bot=1&skip=1350&pause=1' },
    { name: 'busy', query: 'seed=1&bot=1&skip=6000&pause=1' },
    { name: 'busy-serve', query: 'seed=1&bot=1&skip=6070&pause=1' },
    { name: 'busy-oz', query: 'seed=1&bot=1&skip=6000&pause=1&units=oz' },
    { name: 'last-call', query: `seed=1&bot=1&skip=${lastCallTick + 120}&pause=1` },
    { name: 'summary', query: `seed=1&bot=1&skip=${lengthTicks + 60}&pause=1` },
  ];
}

function chromePath(): string {
  return process.env.BU_CHROME ?? '/usr/bin/google-chrome';
}

/** Call `applyGates` before this, and before the run folder is made: a refused run leaves no empty folder. */
async function withShell<T>(fn: (open: (query: string) => Promise<{ page: Page; problems: string[] }>) => Promise<T>): Promise<T> {
  return withMachineLock('browser', async () => {
    const server = await createServer({ server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false }, logLevel: 'error', clearScreen: false });
    let browser: Browser | undefined;
    try {
      await server.listen();
      const base = server.resolvedUrls?.local[0];
      if (!base) throw new Error('the Vite server gave no URL');
      browser = await chromium.launch({ executablePath: chromePath(), headless: true, args: ['--mute-audio'] });
      const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
      return await fn(async (query) => {
        const page = await context.newPage();
        const problems: string[] = [];
        page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
        page.on('console', (m) => {
          if (m.type() === 'error') problems.push(`console error: ${m.text()}`);
        });
        await page.goto(`${base}?${query}`);
        await page.waitForFunction(() => window.__bu?.ready === true, undefined, { timeout: READY_TIMEOUT_MS })
          .catch(() => problems.push(`the page was not ready after ${READY_TIMEOUT_MS / 1000} s`));
        return { page, problems };
      });
    } finally {
      await browser?.close();
      await server.close();
    }
  });
}

const readHook = (page: Page): Promise<ShellHook | undefined> => page.evaluate(() => window.__bu);

function skipOf(query: string): number {
  return Number(new URLSearchParams(query).get('skip') ?? '0');
}

/** `pnpm bu shots [--only a,b] [--shot name 'query']`: PNG files of the shell in a run folder. */
export async function cmdShots(args: string[]): Promise<number> {
  let shots = standardShots();
  const only = args.indexOf('--only');
  if (only >= 0) {
    const names = new Set((args[only + 1] ?? '').split(','));
    shots = shots.filter((s) => names.has(s.name));
  }
  for (let i = args.indexOf('--shot'); i >= 0; i = args.indexOf('--shot', i + 1)) {
    const name = args[i + 1];
    const query = args[i + 2];
    if (!name || !query || !/^[a-z0-9-]+$/.test(name)) throw new Error("--shot wants a kebab-case name and a query, for example --shot pour 'seed=2&bot=1&skip=900&pause=1'");
    shots.push({ name, query: query.replace(/^\?/, '') });
  }
  applyGates('bu shots');
  const dir = makeRunFolder('shots');
  const t0 = Date.now();
  const results = await withShell(async (open) => {
    const out: { name: string; query: string; file: string; tick: number | null; phase: string | null; problems: string[] }[] = [];
    for (const shot of shots) {
      const { page, problems } = await open(shot.query);
      const file = join(dir, `${shot.name}.png`);
      await page.screenshot({ path: file });
      const hook = await readHook(page);
      if (hook) {
        problems.push(...hook.errors.map((e) => `shell error: ${e}`));
        const q = new URLSearchParams(shot.query);
        if (q.get('pause') === '1' && hook.tick !== skipOf(shot.query)) problems.push(`tick is ${hook.tick}, the skip is ${skipOf(shot.query)}`);
      } else problems.push('no window.__bu hook');
      out.push({ name: shot.name, query: shot.query, file, tick: hook?.tick ?? null, phase: hook?.phase ?? null, problems });
      await page.close();
    }
    return out;
  });
  const failures = results.flatMap((r) => r.problems.map((p) => `${r.name}: ${p}`));
  const clean = failures.length === 0;
  writeJson(join(dir, 'summary.json'), { clean, mode: 'shots', seconds: (Date.now() - t0) / 1000, shots: results, failures });
  for (const r of results) console.log(`${r.problems.length === 0 ? 'ok  ' : 'FAIL'} ${r.name.padEnd(10)} tick ${r.tick} ${r.phase} ${r.file}`);
  for (const f of failures) console.log(`  - ${f}`);
  console.log(`${clean ? 'CLEAN' : 'DIRTY'} ${dir}`);
  return clean ? 0 : 1;
}

/** `pnpm bu perf [--seconds N]`: the bot plays in real time. The frame time p95 must stay under 16.7 ms. */
export async function cmdPerf(args: string[]): Promise<number> {
  const i = args.indexOf('--seconds');
  const seconds = i >= 0 ? Number(args[i + 1]) : 20;
  if (!Number.isInteger(seconds) || seconds < 5 || seconds > 120) throw new Error('--seconds wants an integer from 5 to 120');
  const query = 'seed=1&bot=1&skip=3000';
  applyGates('bu perf');
  const dir = makeRunFolder('perf');
  const result = await withShell(async (open) => {
    const { page, problems } = await open(query);
    const start = await readHook(page);
    await page.waitForTimeout(seconds * 1000);
    const end = await readHook(page);
    await page.screenshot({ path: join(dir, 'end.png') });
    await page.close();
    return { problems, start, end };
  });
  const failures = [...result.problems];
  const frames = result.end?.frameMs ?? [];
  const p95 = frames.length > 0 ? percentile(frames, 95) : Number.NaN;
  const max = frames.length > 0 ? Math.max(...frames) : Number.NaN;
  const ticks = (result.end?.tick ?? 0) - (result.start?.tick ?? 0);
  const judged = timingJudged();
  if (result.end) failures.push(...result.end.errors.map((e) => `shell error: ${e}`));
  if (frames.length < seconds * 20) failures.push(`only ${frames.length} frames in ${seconds} s`);
  if (ticks < seconds * 30) failures.push(`the clock advanced ${ticks} ticks in ${seconds} s, expected about ${seconds * 60}`);
  if (judged && !(p95 <= FRAME_BUDGET_MS)) failures.push(`frame p95 ${p95.toFixed(2)} ms is over ${FRAME_BUDGET_MS} ms`);
  const clean = failures.length === 0;
  writeJson(join(dir, 'summary.json'), {
    clean, mode: 'perf', query, seconds, frames: frames.length, ticks,
    frameMsP95: p95, frameMsMax: max, budgetMs: FRAME_BUDGET_MS, timingJudged: judged, failures,
  });
  console.log(`frames ${frames.length}, ticks ${ticks}, p95 ${p95.toFixed(3)} ms, max ${max.toFixed(3)} ms${judged ? '' : ' (not judged: high load)'}`);
  for (const f of failures) console.log(`  - ${f}`);
  console.log(`${clean ? 'CLEAN' : 'DIRTY'} ${dir}`);
  return clean ? 0 : 1;
}
