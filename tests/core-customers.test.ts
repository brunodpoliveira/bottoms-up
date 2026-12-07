import { describe, expect, it } from 'vitest';
import { testBundle, testRules } from './helpers/bundle.ts';
import {
  addAlcohol,
  changeMood,
  cleanSpot,
  createGame,
  createRng,
  customersTick,
  nextInt,
  scheduleNextDecision,
  step,
  type Customer,
  type GameEvent,
  type GameState,
  type StepContext,
} from '../src/core/index.ts';
import type { ContentBundle, Rules } from '../src/content/schema.ts';
import { findScenario, runScenario } from '../src/drivers/index.ts';
import { loadContext } from '../tools/content.ts';

const content = testBundle();
const ctx: StepContext = { content };
const rules = content.rules;

/** A context with some rules changed. */
function ctxWith(over: (r: Rules) => Rules): StepContext {
  const bundle: ContentBundle = { ...content, rules: over(structuredClone(rules)) };
  return { content: bundle };
}

/** A new game at tick `tick`, with no customers. The first arrival is far away unless the test sets it. */
function game(tick = 0, seed = 1): GameState {
  const state = createGame({ seed }, ctx);
  state.tick = tick;
  state.nextArrivalTick = 1_000_000;
  return state;
}

/** Seats a customer at `spot` with an open order placed at the current tick. */
function seat(state: GameState, spot: number, over: Partial<Customer> = {}): Customer {
  const customer: Customer = {
    id: state.nextCustomerId++,
    spot,
    arrivedTick: state.tick,
    mood: 60,
    order: { recipeId: 'screwdriver', placedTick: state.tick },
    graceUntilTick: state.tick + rules.mood.graceTicks,
    nextDecisionTick: null,
    compUsed: false,
    alcoholTenthsMl: 0,
    drunkLevel: 'sober',
    drinksServed: 0,
    ...over,
  };
  state.customers.push(customer);
  state.spots[spot]!.customerId = customer.id;
  return customer;
}

/** Runs `customersTick` at a given tick and returns its events. */
function tickAt(state: GameState, tick: number, c: StepContext = ctx): GameEvent[] {
  state.tick = tick;
  const events: GameEvent[] = [];
  customersTick(state, c, events);
  return events;
}

function names(events: readonly GameEvent[]): string[] {
  return events.map((e) => e.name);
}

describe('arrival (rule 1)', () => {
  it('seats a customer at the first free spot, with the draws in the order mood, recipe, interval', () => {
    const state = game(0, 7);
    state.nextArrivalTick = 120;
    const events = tickAt(state, 120);

    const r = createRng(7);
    const mood = nextInt(r, rules.mood.startMin, rules.mood.startMax);
    const recipeId = rules.shift.menu[nextInt(r, 0, rules.shift.menu.length - 1)];
    const interval = nextInt(r, rules.shift.arrivalMinTicks, rules.shift.arrivalMaxTicks);

    expect(events).toEqual([
      { time: 120, name: 'customer_arrived', detail: { customerId: 1, spot: 0 } },
      { time: 120, name: 'order_placed', detail: { customerId: 1, recipeId } },
    ]);
    expect(state.customers).toEqual([
      {
        id: 1, spot: 0, arrivedTick: 120, mood, order: { recipeId, placedTick: 120 },
        graceUntilTick: 120 + rules.mood.graceTicks, nextDecisionTick: null, compUsed: false,
        alcoholTenthsMl: 0, drunkLevel: 'sober', drinksServed: 0,
      },
    ]);
    expect(state.spots[0]!.customerId).toBe(1);
    expect(state.nextCustomerId).toBe(2);
    expect(state.nextArrivalTick).toBe(120 + interval);
    expect(state.rng).toEqual(r);
  });

  it('does not seat a customer before nextArrivalTick', () => {
    const state = game(0);
    state.nextArrivalTick = 120;
    expect(tickAt(state, 119)).toEqual([]);
    expect(state.customers).toHaveLength(0);
  });

  it('skips a dirty spot and a taken spot', () => {
    const state = game(0);
    state.spots[0]!.dirty = true;
    seat(state, 1);
    state.nextArrivalTick = 10;
    const events = tickAt(state, 10);
    expect(events[0]).toEqual({ time: 10, name: 'customer_arrived', detail: { customerId: 2, spot: 2 } });
  });

  it('does not seat a customer in last call', () => {
    const state = game(0);
    state.phase = 'last_call';
    state.nextArrivalTick = 10;
    expect(tickAt(state, 10)).toEqual([]);
    expect(state.customers).toHaveLength(0);
  });
});

describe('no arrival (rule 2)', () => {
  it('tries again after 60 ticks when no spot is free, with no random draw', () => {
    const state = game(0);
    seat(state, 0);
    seat(state, 1);
    state.spots[2]!.dirty = true;
    state.nextArrivalTick = 50;
    const rngBefore = { ...state.rng };
    expect(tickAt(state, 50)).toEqual([]);
    expect(state.nextArrivalTick).toBe(110);
    expect(state.rng).toEqual(rngBefore);
  });

  it('seats nobody with an empty menu and tries again after arrivalMinTicks', () => {
    const empty: StepContext = { content: { ...content, rules: testRules() } };
    const state = game(0);
    state.nextArrivalTick = 50;
    const rngBefore = { ...state.rng };
    expect(tickAt(state, 50, empty)).toEqual([]);
    expect(state.customers).toHaveLength(0);
    expect(state.nextArrivalTick).toBe(50 + rules.shift.arrivalMinTicks);
    expect(state.rng).toEqual(rngBefore);
  });
});

describe('arrivals through step', () => {
  function arrivals(seed: number, ticks: number, c: StepContext = ctx): { events: GameEvent[]; maxAtBar: number } {
    let state = createGame({ seed }, c);
    const events: GameEvent[] = [];
    let maxAtBar = 0;
    for (let i = 0; i < ticks; i++) {
      const result = step(state, [], c);
      state = result.state;
      events.push(...result.events.filter((e) => e.name === 'customer_arrived' || e.name === 'order_placed'));
      maxAtBar = Math.max(maxAtBar, state.customers.length);
      const seated = state.spots.filter((s) => s.customerId !== null).length;
      expect(seated).toBe(state.customers.length);
    }
    return { events, maxAtBar };
  }

  it('gives the same arrivals for the same seed', () => {
    const a = arrivals(11, 6000);
    const b = arrivals(11, 6000);
    expect(a.events.length).toBeGreaterThan(4);
    expect(a.events).toEqual(b.events);
    expect(arrivals(12, 6000).events).not.toEqual(a.events);
  });

  it('seats at most 3 customers at 3 spots', () => {
    const fast = ctxWith((r) => ({ ...r, shift: { ...r.shift, arrivalMinTicks: 10, arrivalMaxTicks: 10 } }));
    const { events, maxAtBar } = arrivals(3, 400, fast);
    expect(maxAtBar).toBe(3);
    const spots = events.filter((e) => e.name === 'customer_arrived').map((e) => e.detail.spot);
    expect(spots.slice(0, 3)).toEqual([0, 1, 2]);
  });
});

describe('idle driver with the real content', () => {
  it('has customers who arrive, wait with no service and leave angry', () => {
    const real = loadContext();
    const shift = { ...findScenario('idle'), ticks: real.content.rules.shift.lengthTicks };
    const result = runScenario(shift, 1, { ctx: real });
    const arrived = result.events.filter((e) => e.name === 'customer_arrived').length;
    const left = result.events.filter((e) => e.name === 'customer_left');
    expect(arrived).toBeGreaterThan(3);
    expect(left.length).toBeGreaterThan(0);
    expect(left.every((e) => e.detail.reason === 'angry')).toBe(true);
    expect(result.finalState.stats.walkouts).toBe(left.length);
  });
});

describe('waiting (rule 3)', () => {
  it('lowers the mood by decayPerSecond once each second after the grace time', () => {
    const state = game(1000);
    const c = seat(state, 0, { graceUntilTick: 1000 });
    expect(tickAt(state, 1000)).toEqual([]);
    expect(tickAt(state, 1030)).toEqual([]);
    expect(tickAt(state, 1060)).toEqual([
      { time: 1060, name: 'mood_changed', detail: { customerId: c.id, from: 60, to: 60 - rules.mood.decayPerSecond, cause: 'waiting' } },
    ]);
    expect(tickAt(state, 1061)).toEqual([]);
    tickAt(state, 1120);
    expect(c.mood).toBe(60 - 2 * rules.mood.decayPerSecond);
  });

  it('does not lower the mood of a customer with no open order', () => {
    const state = game(1000);
    const c = seat(state, 0, { order: null, graceUntilTick: 0, nextDecisionTick: 5000 });
    expect(tickAt(state, 1200)).toEqual([]);
    expect(c.mood).toBe(60);
  });
});

describe('queasy (rule 4)', () => {
  it('lowers the mood of a queasy customer by queasyDecayPerSecond on each whole second', () => {
    const state = game(0);
    const c = seat(state, 0, { order: null, nextDecisionTick: 99999, alcoholTenthsMl: 1000, drunkLevel: 'queasy' });
    expect(tickAt(state, 601)).toEqual([]);
    expect(tickAt(state, 660)).toContainEqual({
      time: 660, name: 'mood_changed', detail: { customerId: c.id, from: 60, to: 59, cause: 'queasy' },
    });
  });
});

describe('alcohol (rules 5 and 6)', () => {
  it('clears 1 tenth of a ml on each clearTicksPerTenthMl tick, and never goes below 0', () => {
    const state = game(0);
    const c = seat(state, 0, { order: null, nextDecisionTick: 99999, alcoholTenthsMl: 1 });
    const every = rules.alcohol.clearTicksPerTenthMl;
    tickAt(state, every * 10 + 1);
    expect(c.alcoholTenthsMl).toBe(1);
    tickAt(state, every * 10);
    expect(c.alcoholTenthsMl).toBe(0);
    tickAt(state, every * 11);
    expect(c.alcoholTenthsMl).toBe(0);
  });

  it('lowers the level when the alcohol falls under a threshold', () => {
    const state = game(0);
    const c = seat(state, 0, { order: null, nextDecisionTick: 99999, alcoholTenthsMl: rules.alcohol.tipsyTenthsMl, drunkLevel: 'tipsy' });
    const tick = rules.alcohol.clearTicksPerTenthMl * 100;
    expect(tickAt(state, tick)).toEqual([
      { time: tick, name: 'drunk_level_changed', detail: { customerId: c.id, from: 'tipsy', to: 'sober' } },
    ]);
  });

  it('takes the highest level whose threshold the alcohol reaches', () => {
    const a = rules.alcohol;
    const state = game(5);
    const c = seat(state, 0);
    const steps: [number, string][] = [
      [a.tipsyTenthsMl - 1, 'sober'],
      [a.tipsyTenthsMl, 'tipsy'],
      [a.drunkTenthsMl - 1, 'tipsy'],
      [a.drunkTenthsMl, 'drunk'],
      [a.queasyTenthsMl, 'queasy'],
    ];
    const allEvents: GameEvent[] = [];
    for (const [total, level] of steps) {
      addAlcohol(state, c, total - c.alcoholTenthsMl, ctx, allEvents);
      expect(c.drunkLevel).toBe(level);
    }
    expect(allEvents.map((e) => [e.detail.from, e.detail.to])).toEqual([
      ['sober', 'tipsy'],
      ['tipsy', 'drunk'],
      ['drunk', 'queasy'],
    ]);
    expect(names(allEvents)).toEqual(['drunk_level_changed', 'drunk_level_changed', 'drunk_level_changed']);
  });
});

describe('vomit (rule 7)', () => {
  it('is an incident: the spot is dirty and the customer leaves sick', () => {
    const state = game(5);
    const c = seat(state, 1);
    const events: GameEvent[] = [];
    addAlcohol(state, c, rules.alcohol.vomitTenthsMl, ctx, events);
    expect(events).toEqual([
      { time: 5, name: 'drunk_level_changed', detail: { customerId: c.id, from: 'sober', to: 'vomit' } },
      { time: 5, name: 'incident', detail: { customerId: c.id, kind: 'vomit' } },
      { time: 5, name: 'customer_left', detail: { customerId: c.id, reason: 'sick' } },
    ]);
    expect(state.stats.incidents).toBe(1);
    expect(state.spots[1]).toEqual({ customerId: null, dirty: true });
    expect(state.customers).toHaveLength(0);
  });
});

describe('changeMood (rule 8)', () => {
  it('clamps to 100 and emits only when the value changes', () => {
    const state = game(5);
    const c = seat(state, 0, { mood: 95 });
    const events: GameEvent[] = [];
    changeMood(state, c, 20, 'grade', ctx, events);
    expect(c.mood).toBe(100);
    changeMood(state, c, 10, 'grade', ctx, events);
    changeMood(state, c, 0, 'grade', ctx, events);
    expect(events).toEqual([{ time: 5, name: 'mood_changed', detail: { customerId: c.id, from: 95, to: 100, cause: 'grade' } }]);
  });

  it('clamps to 0, and the customer leaves angry as a walkout', () => {
    const state = game(5);
    const c = seat(state, 2, { mood: 10 });
    const events: GameEvent[] = [];
    changeMood(state, c, -35, 'grade', ctx, events);
    expect(events).toEqual([
      { time: 5, name: 'mood_changed', detail: { customerId: c.id, from: 10, to: 0, cause: 'grade' } },
      { time: 5, name: 'customer_left', detail: { customerId: c.id, reason: 'angry' } },
    ]);
    expect(c.mood).toBe(0);
    expect(state.stats.walkouts).toBe(1);
    expect(state.customers).toHaveLength(0);
    expect(state.spots[2]).toEqual({ customerId: null, dirty: false });
  });

  it('lets a waiting customer leave angry at mood 0 and frees the spot (rules 3, 8 and 9)', () => {
    const state = game(0);
    const c = seat(state, 0, { mood: rules.mood.decayPerSecond, graceUntilTick: 0 });
    const events = tickAt(state, 60);
    expect(names(events)).toEqual(['mood_changed', 'customer_left']);
    expect(events[1]!.detail).toEqual({ customerId: c.id, reason: 'angry' });
    expect(state.spots[0]!.customerId).toBeNull();
    expect(state.stats.walkouts).toBe(1);
  });
});

describe('scheduleNextDecision (rule 10)', () => {
  it('clears the order and draws the decision tick', () => {
    const state = game(300, 21);
    const c = seat(state, 0);
    scheduleNextDecision(state, c, ctx);
    const r = createRng(21);
    const wait = nextInt(r, rules.reorder.drinkTicksMin, rules.reorder.drinkTicksMax);
    expect(c.order).toBeNull();
    expect(c.nextDecisionTick).toBe(300 + wait);
  });
});

describe('decision (rule 11)', () => {
  const always = ctxWith((r) => ({ ...r, reorder: { ...r.reorder, chancePermille: 1000 } }));
  const never = ctxWith((r) => ({ ...r, reorder: { ...r.reorder, chancePermille: 0 } }));

  it('places a new order with a new grace time when the chance is true', () => {
    const state = game(0, 4);
    const c = seat(state, 0, { order: null, nextDecisionTick: 2000, mood: rules.reorder.minMood });
    const events = tickAt(state, 2000, always);
    expect(names(events)).toEqual(['order_placed']);
    const recipeId = events[0]!.detail.recipeId;
    expect(rules.shift.menu).toContain(recipeId);
    expect(c.order).toEqual({ recipeId, placedTick: 2000 });
    expect(c.graceUntilTick).toBe(2000 + rules.mood.graceTicks);
    expect(c.nextDecisionTick).toBeNull();
  });

  it('does nothing before the decision tick', () => {
    const state = game(0);
    seat(state, 0, { order: null, nextDecisionTick: 2000 });
    expect(tickAt(state, 1999, always)).toEqual([]);
  });

  it('leaves done when the chance is false', () => {
    const state = game(0);
    const c = seat(state, 0, { order: null, nextDecisionTick: 2000 });
    expect(tickAt(state, 2000, never)).toEqual([{ time: 2000, name: 'customer_left', detail: { customerId: c.id, reason: 'done' } }]);
    expect(state.customers).toHaveLength(0);
    expect(state.spots[0]!.customerId).toBeNull();
  });

  it('leaves done with a mood under minMood, with no random draw', () => {
    const state = game(0);
    seat(state, 0, { order: null, nextDecisionTick: 2000, mood: rules.reorder.minMood - 1 });
    const rngBefore = { ...state.rng };
    expect(names(tickAt(state, 2000, always))).toEqual(['customer_left']);
    expect(state.rng).toEqual(rngBefore);
  });

  it('leaves done when queasy, with no random draw (Bruno, round 8)', () => {
    const state = game(0);
    seat(state, 0, { order: null, nextDecisionTick: 2000, mood: 90, drunkLevel: 'queasy', alcoholTenthsMl: rules.alcohol.queasyTenthsMl });
    const rngBefore = { ...state.rng };
    expect(names(tickAt(state, 2000, always))).toEqual(['customer_left']);
    expect(state.rng).toEqual(rngBefore);
  });

  it('leaves done in last call', () => {
    const state = game(0);
    state.phase = 'last_call';
    seat(state, 0, { order: null, nextDecisionTick: 2000, mood: 90 });
    expect(names(tickAt(state, 2000, always))).toEqual(['customer_left']);
  });
});

describe('cleanSpot (rule 12)', () => {
  it('rejects a spot index out of range', () => {
    for (const spot of [-1, 3, 1.5]) {
      const state = game(5);
      const events: GameEvent[] = [];
      cleanSpot(state, spot, ctx, events);
      expect(events).toEqual([{ time: 5, name: 'command_rejected', detail: { kind: 'clean_spot', reason: 'bad_spot' } }]);
    }
  });

  it('rejects a clean spot', () => {
    const state = game(5);
    const events: GameEvent[] = [];
    cleanSpot(state, 0, ctx, events);
    expect(events).toEqual([{ time: 5, name: 'command_rejected', detail: { kind: 'clean_spot', reason: 'spot_clean' } }]);
  });

  it('cleans a dirty spot: busy time, cost, event', () => {
    const state = game(5);
    state.spots[1]!.dirty = true;
    state.cashCents = 1000;
    const events: GameEvent[] = [];
    cleanSpot(state, 1, ctx, events);
    expect(events).toEqual([{ time: 5, name: 'spot_cleaned', detail: { spot: 1 } }]);
    expect(state.spots[1]!.dirty).toBe(false);
    expect(state.busyUntilTick).toBe(5 + rules.cleaning.ticks);
    expect(state.stats.cleaningCents).toBe(rules.cleaning.costCents);
    expect(state.cashCents).toBe(1000 - rules.cleaning.costCents);
  });

  it('works as the clean_spot command of step, and the player is busy after it', () => {
    const state = game(5);
    state.spots[0]!.dirty = true;
    const first = step(state, [{ kind: 'clean_spot', spot: 0 }], ctx);
    expect(names(first.events)).toContain('spot_cleaned');
    const second = step(first.state, [{ kind: 'clean_spot', spot: 0 }], ctx);
    expect(second.events).toContainEqual({ time: 6, name: 'command_rejected', detail: { kind: 'clean_spot', reason: 'busy' } });
  });
});
