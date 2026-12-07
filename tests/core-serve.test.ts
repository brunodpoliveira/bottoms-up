import { describe, expect, it } from 'vitest';
import { testBundle } from './helpers/bundle.ts';
import {
  createGame,
  serve,
  step,
  type Customer,
  type GameEvent,
  type GameState,
  type Station,
  type StepContext,
} from '../src/core/index.ts';

const content = testBundle();
const ctx: StepContext = { content };
const rules = content.rules;

/** The tick at which the test customers order. */
const ORDER_TICK = 1000;

/** A new game with no customers and no arrivals. */
function game(seed = 1): GameState {
  const state = createGame({ seed }, ctx);
  state.tick = ORDER_TICK;
  state.nextArrivalTick = 1_000_000;
  return state;
}

/** Seats a customer at spot 0 with an open Screwdriver order placed at ORDER_TICK. */
function seat(state: GameState, over: Partial<Customer> = {}): Customer {
  const customer: Customer = {
    id: state.nextCustomerId++,
    spot: 0,
    arrivedTick: ORDER_TICK,
    mood: 60,
    order: { recipeId: 'screwdriver', placedTick: ORDER_TICK },
    graceUntilTick: ORDER_TICK + rules.mood.graceTicks,
    nextDecisionTick: null,
    compUsed: false,
    alcoholTenthsMl: 0,
    drunkLevel: 'sober',
    drinksServed: 0,
    ...over,
  };
  state.customers.push(customer);
  state.spots[customer.spot]!.customerId = customer.id;
  return customer;
}

/** A perfect Screwdriver: highball, 2 scoops, 44.4 ml vodka, 103.5 ml orange juice, stirred. */
function perfectScrewdriver(): Station {
  return {
    glassId: 'highball',
    iceScoops: 2,
    contents: [
      { ingredientId: 'vodka', tenthsMl: 444 },
      { ingredientId: 'orange-juice', tenthsMl: 1035 },
    ],
    methods: ['stir'],
    garnishIds: [],
  };
}

/** A wrong drink: the vodka is missing. */
function wrongScrewdriver(): Station {
  return { ...perfectScrewdriver(), contents: [{ ingredientId: 'orange-juice', tenthsMl: 1035 }] };
}

/** Runs `serve` at ORDER_TICK + wait and returns its events. */
function serveAfter(state: GameState, customer: Customer, wait: number, comp = false): GameEvent[] {
  state.tick = ORDER_TICK + wait;
  const events: GameEvent[] = [];
  serve(state, customer.id, comp, ctx, events);
  return events;
}

function names(events: readonly GameEvent[]): string[] {
  return events.map((e) => e.name);
}

function payment(events: readonly GameEvent[]): Readonly<Record<string, unknown>> | undefined {
  return events.find((e) => e.name === 'payment')?.detail;
}

describe('serve rejects (rule 1)', () => {
  it('rejects an unknown customer with no_customer', () => {
    const state = game();
    state.station = perfectScrewdriver();
    const events: GameEvent[] = [];
    serve(state, 99, false, ctx, events);
    expect(events).toEqual([{ time: ORDER_TICK, name: 'command_rejected', detail: { kind: 'serve', reason: 'no_customer' } }]);
    expect(state.station.glassId).toBe('highball');
  });

  it('rejects a customer with no open order with no_order', () => {
    const state = game();
    state.station = perfectScrewdriver();
    const c = seat(state, { order: null, nextDecisionTick: ORDER_TICK + 2000 });
    const events = serveAfter(state, c, 0);
    expect(events.map((e) => e.detail)).toEqual([{ kind: 'serve', reason: 'no_order' }]);
    expect(state.station.glassId).toBe('highball');
  });

  it('rejects a serve with an empty mat with no_glass', () => {
    const state = game();
    const c = seat(state);
    const events = serveAfter(state, c, 0);
    expect(events.map((e) => e.detail)).toEqual([{ kind: 'serve', reason: 'no_glass' }]);
    expect(c.order).not.toBeNull();
  });

  it('rejects a second free drink for the same customer with comp_used', () => {
    const state = game();
    state.station = perfectScrewdriver();
    const c = seat(state, { compUsed: true });
    const events = serveAfter(state, c, 0, true);
    expect(events.map((e) => e.detail)).toEqual([{ kind: 'serve', reason: 'comp_used' }]);
    expect(state.stats.comps).toBe(0);
    expect(state.station.glassId).toBe('highball');
  });

  it('accepts a paid drink for a customer who used the free drink', () => {
    const state = game();
    state.station = perfectScrewdriver();
    const c = seat(state, { compUsed: true });
    const events = serveAfter(state, c, 0, false);
    expect(names(events)).toContain('payment');
  });
});

describe('serve a perfect Screwdriver (acceptance numbers)', () => {
  it('pays 800 and tips 324 at mood 60, sober, 300 ticks after the order', () => {
    const state = game();
    state.station = perfectScrewdriver();
    const c = seat(state);
    const events = serveAfter(state, c, 300);
    const at = ORDER_TICK + 300;

    expect(events).toEqual([
      { time: at, name: 'drink_served', detail: { customerId: c.id, recipeId: 'screwdriver', comp: false } },
      { time: at, name: 'drink_graded', detail: { customerId: c.id, scorePct: 100, grade: 'perfect', penalties: [] } },
      { time: at, name: 'mood_changed', detail: { customerId: c.id, from: 60, to: 85, cause: 'drink' } },
      { time: at, name: 'payment', detail: { customerId: c.id, price: 800, tip: 324 } },
      { time: at, name: 'drunk_level_changed', detail: { customerId: c.id, from: 'sober', to: 'tipsy' } },
    ]);
    // floor(800 * 25 * 135 * 120 * 100 / 100^4) = 324
    expect(Math.floor((800 * 25 * 135 * 120 * 100) / 100 ** 4)).toBe(324);
  });

  it('updates the stats, the cash, the customer and the mat', () => {
    const state = game();
    state.station = perfectScrewdriver();
    const c = seat(state);
    serveAfter(state, c, 300);

    expect(state.stats.served).toBe(1);
    expect(state.stats.grades).toEqual({ perfect: 1, good: 0, ok: 0, bad: 0, wrong: 0 });
    expect(state.stats.revenueCents).toBe(800);
    expect(state.stats.tipsCents).toBe(324);
    expect(state.cashCents).toBe(1124);
    expect(state.station).toEqual({ glassId: null, iceScoops: 0, contents: [], methods: [], garnishIds: [] });
    // 444 tenths x 400 permille / 1000 = 177.6, rounded down.
    expect(c.alcoholTenthsMl).toBe(177);
    expect(c.mood).toBe(85);
    expect(c.drinksServed).toBe(1);
    expect(c.order).toBeNull();
    const at = ORDER_TICK + 300;
    expect(c.nextDecisionTick).toBeGreaterThanOrEqual(at + rules.reorder.drinkTicksMin);
    expect(c.nextDecisionTick).toBeLessThanOrEqual(at + rules.reorder.drinkTicksMax);
    expect(state.customers).toContain(c);
  });

  it('runs through step: the serve command reaches serve', () => {
    const state = game();
    state.station = perfectScrewdriver();
    const c = seat(state);
    state.tick = ORDER_TICK + 300;
    const { events, state: next } = step(state, [{ kind: 'serve', customerId: c.id, comp: false }], ctx);
    expect(payment(events)).toEqual({ customerId: c.id, price: 800, tip: 324 });
    expect(next.cashCents).toBe(1124);
  });
});

describe('free drink (rule 3)', () => {
  it('pays no price, adds the comp mood before the grade mood, and still tips', () => {
    const state = game();
    state.station = perfectScrewdriver();
    const c = seat(state);
    const events = serveAfter(state, c, 300, true);

    expect(events[0]!.detail).toEqual({ customerId: c.id, recipeId: 'screwdriver', comp: true });
    const moods = events.filter((e) => e.name === 'mood_changed').map((e) => e.detail);
    expect(moods).toEqual([
      { customerId: c.id, from: 60, to: 80, cause: 'comp' },
      { customerId: c.id, from: 80, to: 100, cause: 'drink' },
    ]);
    // The tip uses the recipe price and the mood after the drink (100).
    expect(payment(events)).toEqual({ customerId: c.id, price: 0, tip: Math.floor((800 * 25 * 150 * 120 * 100) / 100 ** 4) });
    expect(c.compUsed).toBe(true);
    expect(state.stats.comps).toBe(1);
    expect(state.stats.revenueCents).toBe(0);
    expect(state.stats.tipsCents).toBe(360);
    expect(state.cashCents).toBe(360);
  });
});

describe('grade mood and walkout (rule 4)', () => {
  it('a wrong drink at mood 20 sends the customer away: no payment, no alcohol', () => {
    const state = game();
    state.station = wrongScrewdriver();
    const c = seat(state, { mood: 20 });
    const events = serveAfter(state, c, 300);

    expect(names(events)).toEqual(['drink_served', 'drink_graded', 'drink_refused', 'mood_changed', 'customer_left']);
    expect(events[1]!.detail).toMatchObject({ grade: 'wrong', scorePct: 0 });
    expect(events[4]!.detail).toEqual({ customerId: c.id, reason: 'angry' });
    expect(state.customers).not.toContain(c);
    expect(state.spots[0]!.customerId).toBeNull();
    expect(state.stats.served).toBe(1);
    expect(state.stats.grades.wrong).toBe(1);
    expect(state.stats.walkouts).toBe(1);
    expect(state.cashCents).toBe(0);
    expect(c.alcoholTenthsMl).toBe(0);
    expect(c.drinksServed).toBe(0);
  });

  it('an ok drink is accepted: the customer pays and drinks it', () => {
    const state = game();
    // No ice (-10%) and no stir (-15%): 75%, an ok grade.
    state.station = { ...perfectScrewdriver(), iceScoops: 0, methods: [] };
    const c = seat(state);
    const events = serveAfter(state, c, 300);
    expect(events[1]!.detail).toMatchObject({ grade: 'ok' });
    expect(names(events)).not.toContain('drink_refused');
    expect(payment(events)).toMatchObject({ customerId: c.id, price: 800 });
    expect(c.alcoholTenthsMl).toBeGreaterThan(0);
    expect(c.order).toBeNull();
    expect(state.stats.refused).toBe(0);
  });
});

describe('refusal (Bruno, round 8)', () => {
  /** Half the vodka (amount 85%), no ice (-10%), no stir (-15%): 60%, a bad grade. */
  const badScrewdriver = (): Station => ({
    ...perfectScrewdriver(),
    iceScoops: 0,
    methods: [],
    contents: [{ ingredientId: 'vodka', tenthsMl: 222 }, { ingredientId: 'orange-juice', tenthsMl: 1035 }],
  });

  for (const [grade, station] of [['wrong', wrongScrewdriver], ['bad', badScrewdriver]] as const) {
    it(`a ${grade} drink is refused: no payment, no alcohol, the order stays open`, () => {
      const state = game();
      state.station = station();
      const c = seat(state);
      const events = serveAfter(state, c, 300);

      expect(names(events)).toEqual(['drink_served', 'drink_graded', 'drink_refused', 'mood_changed']);
      expect(events[2]!.detail).toEqual({ customerId: c.id, recipeId: 'screwdriver', grade, wasteCents: 0 });
      expect(c.mood).toBe(60 + rules.mood.deltaByGrade[grade]);
      expect(c.order).toEqual({ recipeId: 'screwdriver', placedTick: ORDER_TICK });
      expect(c.nextDecisionTick).toBeNull();
      expect(c.alcoholTenthsMl).toBe(0);
      expect(c.drinksServed).toBe(0);
      expect(state.cashCents).toBe(0);
      expect(state.stats.revenueCents).toBe(0);
      expect(state.stats.wasteCents).toBe(0);
      expect(state.stats.refused).toBe(1);
      expect(state.stats.grades[grade]).toBe(1);
      expect(state.station.glassId).toBeNull();
    });
  }

  it('a refused drink does not spend the free drink', () => {
    const state = game();
    state.station = badScrewdriver();
    const c = seat(state);
    const events = serveAfter(state, c, 300, true);
    expect(names(events)).toContain('drink_refused');
    expect(c.compUsed).toBe(false);
    expect(state.stats.comps).toBe(0);
    expect(c.mood).toBe(60 + rules.mood.deltaByGrade.bad);
  });

  it('the customer accepts the next correct drink for the same order', () => {
    const state = game();
    state.station = wrongScrewdriver();
    const c = seat(state);
    serveAfter(state, c, 300);
    state.station = perfectScrewdriver();
    const events = serveAfter(state, c, 600);
    expect(names(events)).not.toContain('drink_refused');
    expect(payment(events)).toMatchObject({ price: 800 });
    expect(c.order).toBeNull();
    expect(c.drinksServed).toBe(1);
  });

  it('with the waste cost on, the bar pays the ingredients of a refused drink', () => {
    const wasteCtx: StepContext = { content: testBundle({ rules: { ...rules, refusal: { ...rules.refusal, wasteCost: true } } }) };
    const state = createGame({ seed: 1 }, wasteCtx);
    state.tick = ORDER_TICK;
    state.nextArrivalTick = 1_000_000;
    state.station = wrongScrewdriver();
    const c = seat(state);
    state.tick = ORDER_TICK + 300;
    const events: GameEvent[] = [];
    serve(state, c.id, false, wasteCtx, events);
    // 103.5 ml of orange juice at 300 cents a litre: 31.05, rounded down to 31.
    expect(events[2]!.detail).toMatchObject({ wasteCents: 31 });
    expect(state.stats.wasteCents).toBe(31);
    expect(state.cashCents).toBe(-31);
  });
});

describe('tip speed factor (rule 5)', () => {
  const cases: [number, number][] = [
    [0, 120],
    [rules.tips.fastTicks, rules.tips.fastPct],
    [rules.tips.fastTicks + 1, rules.tips.normalPct],
    [rules.tips.normalTicks, rules.tips.normalPct],
    [rules.tips.normalTicks + 1, rules.tips.slowPct],
  ];
  for (const [wait, speedPct] of cases) {
    it(`a wait of ${wait} ticks uses ${speedPct}%`, () => {
      const state = game();
      state.station = perfectScrewdriver();
      const c = seat(state);
      const events = serveAfter(state, c, wait);
      expect(payment(events)!.tip).toBe(Math.floor((800 * 25 * 135 * speedPct * 100) / 100 ** 4));
    });
  }
});

describe('tip drunk bonus (rule 5)', () => {
  const cases: [Customer['drunkLevel'], number, number][] = [
    ['sober', 0, 0],
    ['tipsy', 200, rules.tips.tipsyBonusPct],
    ['drunk', 500, rules.tips.drunkBonusPct],
    ['queasy', 1000, 0],
  ];
  for (const [level, alcohol, bonusPct] of cases) {
    it(`a ${level} customer gives a bonus of ${bonusPct}%, from the level before the drink`, () => {
      const state = game();
      state.station = perfectScrewdriver();
      const c = seat(state, { drunkLevel: level, alcoholTenthsMl: alcohol });
      const events = serveAfter(state, c, 300);
      expect(payment(events)!.tip).toBe(Math.floor((800 * 25 * 135 * 120 * (100 + bonusPct)) / 100 ** 4));
    });
  }

  it('the exact tipsy and drunk numbers', () => {
    expect(Math.floor((800 * 25 * 135 * 120 * 110) / 100 ** 4)).toBe(356);
    expect(Math.floor((800 * 25 * 135 * 120 * 120) / 100 ** 4)).toBe(388);
  });
});

describe('alcohol and next decision (rule 6)', () => {
  it('a customer who vomits after the drink pays, then leaves sick with no next decision', () => {
    const state = game();
    state.station = perfectScrewdriver();
    const c = seat(state, { drunkLevel: 'queasy', alcoholTenthsMl: 1300 });
    const events = serveAfter(state, c, 300);

    expect(names(events)).toEqual([
      'drink_served',
      'drink_graded',
      'mood_changed',
      'payment',
      'drunk_level_changed',
      'incident',
      'customer_left',
    ]);
    expect(events[6]!.detail).toEqual({ customerId: c.id, reason: 'sick' });
    expect(state.stats.incidents).toBe(1);
    expect(state.spots[0]!.dirty).toBe(true);
    expect(state.cashCents).toBe(800 + 324);
    expect(c.drinksServed).toBe(0);
    expect(c.nextDecisionTick).toBeNull();
  });

  it('a second drink adds to drinksServed', () => {
    const state = game();
    state.station = perfectScrewdriver();
    const c = seat(state, { drinksServed: 2 });
    serveAfter(state, c, 300);
    expect(c.drinksServed).toBe(3);
  });

  it('the next decision draw is deterministic for the seed', () => {
    const a = game(5);
    const b = game(5);
    for (const s of [a, b]) {
      s.station = perfectScrewdriver();
      serveAfter(s, seat(s), 300);
    }
    expect(a.customers[0]!.nextDecisionTick).toBe(b.customers[0]!.nextDecisionTick);
    expect(a.rng).toEqual(b.rng);
  });
});
