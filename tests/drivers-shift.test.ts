// The bartender driver plays a whole shift with the real content on seeds 1 to 10 (task 0106, milestone M2).
import { describe, expect, it } from 'vitest';
import { createGame, type Command, type Customer, type GameState } from '../src/core/index.ts';
import { bartenderDriver, findScenario, runScenario, type SimResult } from '../src/drivers/index.ts';
import { loadContext } from '../tools/content.ts';

const ctx = loadContext();
const scenario = findScenario('shift');
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const runs: SimResult[] = SEEDS.map((seed) => runScenario(scenario, seed, { ctx }));

function named(run: SimResult, name: string) {
  return run.events.filter((e) => e.name === name);
}

interface ShiftSummary {
  seed: number;
  served: number;
  perfect: number;
  walkouts: number;
  incidents: number;
  cashCents: number;
}

/** The numbers of one shift, from its events only. */
function summaryOf(run: SimResult): ShiftSummary {
  const graded = named(run, 'drink_graded');
  return {
    seed: run.seed,
    served: named(run, 'drink_served').length,
    perfect: graded.filter((e) => e.detail.grade === 'perfect').length,
    walkouts: named(run, 'customer_left').filter((e) => e.detail.reason === 'angry').length,
    incidents: named(run, 'incident').length,
    cashCents: named(run, 'shift_ended')[0]?.detail.cashCents as number,
  };
}

describe('the shift scenario', () => {
  it('runs for rules.shift.lengthTicks of the real content', () => {
    expect(scenario.ticks).toBe(ctx.content.rules.shift.lengthTicks);
    expect(scenario.ticks).toBe(18000);
    expect(scenario.driver).toBe(bartenderDriver);
    expect(bartenderDriver.structural).toBe(true);
  });

  it('prints served, perfect, walkouts, incidents and cash for each seed', () => {
    const table = runs.map(summaryOf);
    console.table(table);
    expect(table).toHaveLength(SEEDS.length);
  });
});

describe.each(runs.map((run) => [run.seed, run] as const))('the bartender driver, seed %i', (_seed, run) => {
  it('ends the shift once', () => {
    expect(named(run, 'shift_ended')).toHaveLength(1);
  });

  it('sends no command that the core rejects', () => {
    expect(named(run, 'command_rejected')).toEqual([]);
  });

  it('cheats in no way', () => {
    expect(named(run, 'driver_assist')).toEqual([]);
  });

  it('serves at least 15 drinks', () => {
    expect(named(run, 'drink_served').length).toBeGreaterThanOrEqual(15);
  });

  it('agrees with the shift stats of the core', () => {
    const summary = summaryOf(run);
    const stats = run.finalState.stats;
    expect(summary.served).toBe(stats.served);
    expect(summary.perfect).toBe(stats.grades.perfect);
    expect(summary.walkouts).toBe(stats.walkouts);
    expect(summary.incidents).toBe(stats.incidents);
    expect(summary.cashCents).toBe(run.finalState.cashCents);
  });

});

describe('the shift replay', () => {
  it('replays the inputs of seed 1 to the same hash', () => {
    const run = runs[0]!;
    expect(runScenario(scenario, run.seed, { ctx, replay: run.inputs }).hash).toBe(run.hash);
  });
});

/** A game at tick 200 with no customers and an empty mat. */
function bareGame(): GameState {
  const state = createGame({ seed: 1 }, ctx);
  state.tick = 200;
  state.nextArrivalTick = 1_000_000;
  return state;
}

function seat(state: GameState, id: number, spot: number, recipeId: string, placedTick: number): Customer {
  const customer: Customer = {
    id, spot, arrivedTick: placedTick, mood: 60, order: { recipeId, placedTick },
    graceUntilTick: placedTick + 480, nextDecisionTick: null, compUsed: false,
    alcoholTenthsMl: 0, drunkLevel: 'sober', drinksServed: 0,
  };
  state.customers.push(customer);
  state.spots[spot]!.customerId = id;
  return customer;
}

/** A highball with 2 ice and the vodka of a screwdriver, ready for the orange juice. */
function halfScrewdriver(state: GameState): void {
  state.station = { glassId: 'highball', iceScoops: 2, contents: [{ ingredientId: 'vodka', tenthsMl: 444 }], methods: [], garnishIds: [] };
}

function next(state: GameState): readonly Command[] {
  return bartenderDriver.commands(state, ctx, []);
}

describe('the bartender driver, single ticks', () => {
  it('dumps the glass when its customer left and nobody else ordered the recipe', () => {
    const state = bareGame();
    seat(state, 1, 0, 'tequila-shot', 100);
    halfScrewdriver(state);
    expect(next(state)).toEqual([{ kind: 'dump' }]);
  });

  it('dumps the glass also during a pour', () => {
    const state = bareGame();
    halfScrewdriver(state);
    state.pour = { ingredientId: 'orange-juice', startTick: 190, pouredTenthsMl: 5, spilledTenthsMl: 0 };
    expect(next(state)).toEqual([{ kind: 'dump' }]);
  });

  it('gives the drink to the next customer who ordered the same recipe', () => {
    const state = bareGame();
    seat(state, 1, 0, 'tequila-shot', 100);
    seat(state, 2, 1, 'screwdriver', 150);
    state.station = { ...state.station, glassId: 'highball', iceScoops: 2 };
    state.station.contents = [{ ingredientId: 'vodka', tenthsMl: 444 }, { ingredientId: 'orange-juice', tenthsMl: 1035 }];
    state.station.methods = ['stir'];
    expect(next(state)).toEqual([{ kind: 'serve', customerId: 2, comp: false }]);
  });

  it('makes the drink of the oldest open order first', () => {
    const state = bareGame();
    seat(state, 1, 0, 'draft-beer', 150);
    seat(state, 2, 1, 'tequila-shot', 100);
    expect(next(state)).toEqual([{ kind: 'place_glass', glassId: 'shot' }]);
  });

  it('waits for the drip to end before the next step', () => {
    const state = bareGame();
    seat(state, 1, 0, 'screwdriver', 100);
    halfScrewdriver(state);
    state.drip = { ingredientId: 'vodka', stopTick: 195, drippedTenthsMl: 7, spilledTenthsMl: 0 };
    expect(next(state)).toEqual([]);
    state.drip = null;
    expect(next(state)).toEqual([{ kind: 'pour_start', ingredientId: 'orange-juice' }]);
  });

  it('cleans a dirty spot before a new drink, but not after last call', () => {
    const state = bareGame();
    seat(state, 1, 0, 'screwdriver', 100);
    state.spots[2]!.dirty = true;
    expect(next(state)).toEqual([{ kind: 'clean_spot', spot: 2 }]);
    state.phase = 'last_call';
    expect(next(state)).toEqual([{ kind: 'place_glass', glassId: 'highball' }]);
  });

  it('sends nothing while it is busy or after closing', () => {
    const state = bareGame();
    seat(state, 1, 0, 'screwdriver', 100);
    state.busyUntilTick = 300;
    expect(next(state)).toEqual([]);
    state.busyUntilTick = 0;
    state.phase = 'closed';
    expect(next(state)).toEqual([]);
  });
});

describe('over seeds 1 to 10', () => {
  it('grades each of the 5 recipes perfect at least once', () => {
    const perfect = new Set<string>();
    for (const run of runs) {
      // The core emits `drink_graded` directly after the `drink_served` of the same drink.
      let served = '';
      for (const e of run.events) {
        if (e.name === 'drink_served') served = e.detail.recipeId as string;
        if (e.name === 'drink_graded' && e.detail.grade === 'perfect') perfect.add(served);
      }
    }
    expect(ctx.content.recipes).toHaveLength(5);
    expect([...perfect].sort()).toEqual(ctx.content.recipes.map((r) => r.id).sort());
  });
});
