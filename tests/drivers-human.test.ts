// The real-input driver plays whole shifts through the shell input module (task 0301, milestone M4).
// A whole shift costs about 2 s, so the tests share 10 whole shifts. The determinism tests use a short shift.
import { describe, expect, it, vi } from 'vitest';
import type { Command } from '../src/core/index.ts';
import {
  findScenario, HUMAN_PROFILES, runScenario,
  type Driver, type HumanDriver, type Scenario, type SimResult,
} from '../src/drivers/index.ts';
import * as shellInput from '../src/shell/input.ts';
import { computeLayout, hitTest } from '../src/shell/layout.ts';
import { loadContext } from '../tools/content.ts';

// Wrap handleInput with a spy, so a test can compare the driver commands with the results of handleInput.
vi.mock('../src/shell/input.ts', async (importOriginal) => {
  const mod = await importOriginal<typeof shellInput>();
  return { ...mod, handleInput: vi.fn(mod.handleInput) };
});
const handleInputSpy = vi.mocked(shellInput.handleInput);

const ctx = loadContext();
const layout = computeLayout(ctx.content);
const expert = findScenario('shift-expert');
const average = findScenario('shift-human');
const novice = findScenario('shift-novice');
const BOOK_TICKS = HUMAN_PROFILES.novice.bookTicks;

/** The scenario with a driver that the test keeps, so the test can read its log. */
function withDriver(scenario: Scenario, driver: Driver, ticks = scenario.ticks): Scenario {
  return { ...scenario, ticks, makeDriver: () => driver };
}

interface Play {
  readonly run: SimResult;
  readonly driver: HumanDriver;
  /** The commands that handleInput gave during the run, in order. */
  readonly fromInput: readonly Command[];
}

function play(scenario: Scenario, seed: number, ticks = scenario.ticks): Play {
  const driver = scenario.makeDriver!(seed) as HumanDriver;
  handleInputSpy.mockClear();
  const run = runScenario(withDriver(scenario, driver, ticks), seed, { ctx });
  const fromInput = handleInputSpy.mock.results.flatMap((r) => (r.type === 'return' ? r.value.commands : []));
  return { run, driver, fromInput };
}

const SEEDS = [1, 2, 3, 4, 5];
const expertPlays = SEEDS.map((seed) => play(expert, seed));
const novicePlays = SEEDS.map((seed) => play(novice, seed));
const allPlays = [...expertPlays, ...novicePlays];

function named(run: SimResult, name: string) {
  return run.events.filter((e) => e.name === name);
}

describe('the human scenarios', () => {
  it('play a whole shift with a new real-input driver for each run', () => {
    for (const [scenario, profile] of [[expert, 'expert'], [average, 'average'], [novice, 'novice']] as const) {
      expect(scenario.ticks).toBe(ctx.content.rules.shift.lengthTicks);
      expect(scenario.goldenSeeds).toEqual([1]);
      const a = scenario.makeDriver!(1) as HumanDriver;
      expect(a.structural).toBe(false);
      expect(a.profile).toBe(HUMAN_PROFILES[profile]);
      expect(scenario.makeDriver!(1)).not.toBe(a);
    }
  });

  it.each(allPlays.map((p) => [p.driver.name, p.run.seed, p] as const))('%s, seed %i: ends the shift once on the summary, with no assist', (_n, _s, p) => {
    expect(named(p.run, 'shift_ended')).toHaveLength(1);
    expect(p.run.finalState.phase).toBe('closed');
    expect(named(p.run, 'driver_assist')).toEqual([]);
    expect(p.run.finalState.stats.served).toBeGreaterThan(0);
  });
});

describe('determinism (a short shift of 6000 ticks, with novice book reads)', () => {
  const SHORT = 6000;
  const first = play(novice, 2, SHORT);

  it('gives the same hash for the same seed two times', () => {
    const again = play(novice, 2, SHORT);
    expect(again.run.hash).toBe(first.run.hash);
    expect(again.run.inputs).toEqual(first.run.inputs);
    expect(again.driver.log).toEqual(first.driver.log);
    expect(first.driver.log.some((t) => t.event.type === 'key')).toBe(true);
  });

  it('replays the recorded commands to the same hash', () => {
    const replayed = runScenario({ ...novice, ticks: SHORT }, 2, { ctx, replay: first.run.inputs });
    expect(replayed.hash).toBe(first.run.hash);
  });

  it('replays the recorded input events through handleInput to the same hash', () => {
    const log = first.driver.log;
    let input = shellInput.initialInput();
    let i = 0;
    const replayer: Driver = {
      name: 'input-replay',
      structural: false,
      commands(state) {
        const out: Command[] = [];
        while (i < log.length && log[i]!.tick === state.tick) {
          const res = shellInput.handleInput(input, log[i]!.event, layout, state, ctx.content.recipes);
          input = res.input;
          out.push(...res.commands);
          i += 1;
        }
        return out;
      },
    };
    expect(runScenario(withDriver(novice, replayer, SHORT), 2, { ctx }).hash).toBe(first.run.hash);
    expect(i).toBe(log.length);
  });
});

describe('the input path', () => {
  it('returns only the commands that handleInput gives, in the same order', () => {
    for (const p of allPlays) {
      expect(p.run.inputs.length).toBeGreaterThan(0);
      expect(p.run.inputs.map((tc) => tc.command)).toEqual(p.fromInput);
    }
  });

  it('presses and releases the button only inside a bar region', () => {
    for (const p of allPlays) {
      for (const { event } of p.driver.log) {
        if (event.type === 'key') continue;
        expect(hitTest(layout, event.x, event.y, 'bar')).not.toBeNull();
      }
    }
  });

  it('opens the book (r key) as a novice, and closes it with Escape after 180 ticks', () => {
    for (const p of novicePlays) {
      const keys = p.driver.log.filter((t) => t.event.type === 'key');
      expect(keys.length).toBeGreaterThan(0);
      // One look in the book for each recipe at most.
      expect(keys.length).toBeLessThanOrEqual(2 * ctx.content.recipes.length);
      for (let k = 0; k < keys.length; k += 2) {
        expect(keys[k]!.event).toEqual({ type: 'key', key: 'r' });
        // The shift can end while the book is open.
        if (k + 1 === keys.length) {
          expect(keys[k]!.tick + BOOK_TICKS).toBeGreaterThanOrEqual(novice.ticks);
          continue;
        }
        expect(keys[k + 1]!.event).toEqual({ type: 'key', key: 'Escape' });
        expect(keys[k + 1]!.tick - keys[k]!.tick).toBe(BOOK_TICKS);
      }
    }
  });

  it('never opens the book as an expert', () => {
    for (const p of expertPlays) expect(p.driver.log.some((t) => t.event.type === 'key')).toBe(false);
  });
});

describe('skill', () => {
  it('serves more drinks as an expert than as a novice, on the mean of seeds 1 to 5', () => {
    const mean = (plays: readonly Play[]): number => plays.reduce((a, p) => a + p.run.finalState.stats.served, 0) / plays.length;
    const e = mean(expertPlays);
    const n = mean(novicePlays);
    console.log(`served, mean of seeds 1-5: expert ${e}, novice ${n}`);
    expect(e).toBeGreaterThan(n);
  });

  it('grades each of the 5 recipes perfect at least once as an expert, over seeds 1 to 20', () => {
    expect(ctx.content.recipes).toHaveLength(5);
    const all = ctx.content.recipes.map((r) => r.id).sort();
    const perfect = new Set<string>();
    // Seeds 1 to 5 are already played. The next seeds play only while a recipe has no perfect.
    for (let seed = 1; seed <= 20 && perfect.size < all.length; seed++) {
      const run = seed <= expertPlays.length ? expertPlays[seed - 1]!.run : runScenario(expert, seed, { ctx });
      // The core emits `drink_graded` directly after the `drink_served` of the same drink.
      let served = '';
      for (const e of run.events) {
        if (e.name === 'drink_served') served = e.detail.recipeId as string;
        if (e.name === 'drink_graded' && e.detail.grade === 'perfect') perfect.add(served);
      }
    }
    expect([...perfect].sort()).toEqual(all);
  });
});
