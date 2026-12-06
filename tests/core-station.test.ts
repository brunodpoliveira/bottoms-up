import { describe, expect, it } from 'vitest';
import { testBundle } from './helpers/bundle.ts';
import { createGame, hashState, step, takeGlass } from '../src/core/index.ts';
import type { Command, GameEvent, GameState, StepContext } from '../src/core/index.ts';

const ctx: StepContext = { content: testBundle() };
const rules = ctx.content.rules;

/** A small driver: a state, all events so far, and a way to step to a tick. */
class Bar {
  state: GameState = createGame({ seed: 1 }, ctx);
  events: GameEvent[] = [];

  /** Runs one step at the current tick with these commands. Returns the events of that step. */
  do(...commands: Command[]): readonly GameEvent[] {
    const res = step(this.state, commands, ctx);
    this.state = res.state;
    this.events.push(...res.events);
    // No float ever enters the state.
    hashState(this.state);
    return res.events;
  }

  /** Steps with no commands until the current tick is `tick`. */
  until(tick: number): void {
    while (this.state.tick < tick) this.do();
  }

  /** Steps with the commands at `tick`. */
  at(tick: number, ...commands: Command[]): readonly GameEvent[] {
    this.until(tick);
    return this.do(...commands);
  }

  named(name: string): GameEvent[] {
    return this.events.filter((e) => e.name === name);
  }

  liquid(): number {
    return this.state.station.contents.reduce((s, c) => s + c.tenthsMl, 0);
  }
}

function rejected(events: readonly GameEvent[]): unknown[] {
  return events.filter((e) => e.name === 'command_rejected').map((e) => e.detail);
}

function withGlass(glassId: string): Bar {
  const bar = new Bar();
  bar.do({ kind: 'place_glass', glassId });
  return bar;
}

/** Pours `ingredientId` from `start` and stops at `stop`, then lets the drip end. */
function pour(bar: Bar, ingredientId: string, start: number, stop: number): void {
  bar.at(start, { kind: 'pour_start', ingredientId });
  bar.at(stop, { kind: 'pour_stop' });
  bar.until(stop + rules.pour.dripTicks);
}

describe('acceptance numbers', () => {
  it('pours 436 tenths of vodka from tick 0 to tick 141, then drips 15 tenths over ticks 141 to 152', () => {
    const bar2 = new Bar();
    // pour_start at tick 0 needs the glass at tick 0 too: both commands in one step.
    bar2.do({ kind: 'place_glass', glassId: 'highball' }, { kind: 'pour_start', ingredientId: 'vodka' });
    bar2.until(140);
    expect(bar2.liquid()).toBe(Math.floor((130 * 200) / 60));
    bar2.do(); // tick 140: the last flow tick.
    expect(bar2.liquid()).toBe(436);
    expect(Math.floor((131 * 200) / 60)).toBe(436);
    const stopEvents = bar2.do({ kind: 'pour_stop' }); // tick 141
    expect(stopEvents.find((e) => e.name === 'pour_stopped')?.detail).toEqual({ ingredientId: 'vodka', amountTenthsMl: 436 });
    expect(bar2.liquid()).toBe(436 + 1); // drip k = 1: floor(15 / 12) = 1, no flow on the stop tick.
    bar2.until(152);
    expect(bar2.state.drip).not.toBeNull();
    bar2.do(); // tick 152: drip k = 12.
    expect(bar2.state.drip).toBeNull();
    expect(bar2.liquid()).toBe(451);
    bar2.until(200);
    expect(bar2.liquid()).toBe(451);
    expect(bar2.state.station.contents).toEqual([{ ingredientId: 'vodka', tenthsMl: 451 }]);
  });

  it('spills 100 tenths of a 700-tenth tequila pour into a 600-tenth shot glass, and costs 25 cents', () => {
    const bar = new Bar();
    bar.do({ kind: 'place_glass', glassId: 'shot' }, { kind: 'pour_start', ingredientId: 'tequila' });
    // Last flow tick 219: e = 210, floor(210 * 200 / 60) = 700.
    bar.until(220);
    expect(bar.state.pour?.pouredTenthsMl).toBe(700);
    expect(bar.state.pour?.spilledTenthsMl).toBe(100);
    expect(bar.liquid()).toBe(600);
    expect(bar.state.stats.spillCents).toBe(25);
    expect(bar.state.cashCents).toBe(-25);
    const spill = bar.named('spill');
    expect(spill.reduce((s, e) => s + (e.detail.amountTenthsMl as number), 0)).toBe(100);
    for (const e of spill) expect(e.detail.ingredientId).toBe('tequila');
    // One spill event for each tick with a spill.
    expect(new Set(spill.map((e) => e.time)).size).toBe(spill.length);
    const stop = bar.do({ kind: 'pour_stop' });
    expect(stop.find((e) => e.name === 'pour_stopped')?.detail).toEqual({ ingredientId: 'tequila', amountTenthsMl: 700 });
    // The drip spills too, with its own total: floor(15 * 2500 / 10000) = 3 cents.
    bar.until(240);
    expect(bar.state.drip).toBeNull();
    expect(bar.liquid()).toBe(600);
    expect(bar.state.stats.spillCents).toBe(28);
    expect(bar.state.cashCents).toBe(-28);
  });
});

describe('place_glass (rule 1)', () => {
  it('places a known glass and emits glass_placed', () => {
    const bar = new Bar();
    const ev = bar.do({ kind: 'place_glass', glassId: 'highball' });
    expect(bar.state.station.glassId).toBe('highball');
    expect(ev.find((e) => e.name === 'glass_placed')?.detail).toEqual({ glassId: 'highball' });
  });

  it('rejects unknown_glass and glass_on_mat', () => {
    const bar = new Bar();
    expect(rejected(bar.do({ kind: 'place_glass', glassId: 'boot' }))).toEqual([{ kind: 'place_glass', reason: 'unknown_glass' }]);
    expect(bar.state.station.glassId).toBeNull();
    bar.do({ kind: 'place_glass', glassId: 'shot' });
    expect(rejected(bar.do({ kind: 'place_glass', glassId: 'pint' }))).toEqual([{ kind: 'place_glass', reason: 'glass_on_mat' }]);
    expect(bar.state.station.glassId).toBe('shot');
  });
});

describe('add_ice (rule 2)', () => {
  it('adds one scoop and emits the new total', () => {
    const bar = withGlass('highball');
    expect(bar.do({ kind: 'add_ice' }).find((e) => e.name === 'ice_added')?.detail).toEqual({ scoops: 1 });
    expect(bar.do({ kind: 'add_ice' }).find((e) => e.name === 'ice_added')?.detail).toEqual({ scoops: 2 });
    expect(bar.state.station.iceScoops).toBe(2);
  });

  it('rejects no_glass', () => {
    const bar = new Bar();
    expect(rejected(bar.do({ kind: 'add_ice' }))).toEqual([{ kind: 'add_ice', reason: 'no_glass' }]);
  });

  it('rejects ice_full at maxScoops', () => {
    const bar = withGlass('pint'); // 5700 tenths: room for 9 scoops, the rule stops at 5.
    for (let i = 0; i < rules.ice.maxScoops; i++) bar.do({ kind: 'add_ice' });
    expect(bar.state.station.iceScoops).toBe(rules.ice.maxScoops);
    expect(rejected(bar.do({ kind: 'add_ice' }))).toEqual([{ kind: 'add_ice', reason: 'ice_full' }]);
    expect(bar.state.station.iceScoops).toBe(rules.ice.maxScoops);
  });

  it('rejects no_space when ice plus liquid would be over the capacity', () => {
    const bar = withGlass('shot');
    expect(bar.do({ kind: 'add_ice' }).some((e) => e.name === 'ice_added')).toBe(true); // 600 of 600.
    expect(rejected(bar.do({ kind: 'add_ice' }))).toEqual([{ kind: 'add_ice', reason: 'no_space' }]);

    const bar2 = withGlass('shot');
    pour(bar2, 'tequila', 1, 13); // e = 2 on the last flow tick: 6 tenths, then 15 of drip.
    expect(bar2.liquid()).toBe(21);
    expect(rejected(bar2.do({ kind: 'add_ice' }))).toEqual([{ kind: 'add_ice', reason: 'no_space' }]);
    expect(bar2.state.station.iceScoops).toBe(0);
  });
});

describe('pour_start (rule 3)', () => {
  it('starts a pour and emits pour_started', () => {
    const bar = withGlass('highball');
    const ev = bar.do({ kind: 'pour_start', ingredientId: 'vodka' });
    expect(ev.find((e) => e.name === 'pour_started')?.detail).toEqual({ ingredientId: 'vodka' });
    expect(bar.state.pour).toEqual({ ingredientId: 'vodka', startTick: 1, pouredTenthsMl: 0, spilledTenthsMl: 0 });
  });

  it('rejects no_glass, unknown_ingredient and already_pouring', () => {
    const bar = new Bar();
    expect(rejected(bar.do({ kind: 'pour_start', ingredientId: 'vodka' }))).toEqual([{ kind: 'pour_start', reason: 'no_glass' }]);
    bar.do({ kind: 'place_glass', glassId: 'highball' });
    expect(rejected(bar.do({ kind: 'pour_start', ingredientId: 'gin' }))).toEqual([{ kind: 'pour_start', reason: 'unknown_ingredient' }]);
    expect(bar.state.pour).toBeNull();
    bar.do({ kind: 'pour_start', ingredientId: 'vodka' });
    expect(rejected(bar.do({ kind: 'pour_start', ingredientId: 'cola' }))).toEqual([{ kind: 'pour_start', reason: 'already_pouring' }]);
    expect(bar.state.pour?.ingredientId).toBe('vodka');
  });

  it('ends a drip at once: the remaining drip goes into the glass', () => {
    const bar = withGlass('highball');
    bar.at(1, { kind: 'pour_start', ingredientId: 'vodka' });
    bar.at(40, { kind: 'pour_stop' }); // last flow tick 39: e = 29, floor(29 * 200 / 60) = 96.
    bar.until(45); // drip k = 1..5 done: floor(5 * 15 / 12) = 6.
    expect(bar.liquid()).toBe(96 + 6);
    bar.do({ kind: 'pour_start', ingredientId: 'orange-juice' }); // tick 45
    expect(bar.state.drip).toBeNull();
    expect(bar.state.station.contents).toEqual([{ ingredientId: 'vodka', tenthsMl: 96 + 15 }]);
  });
});

describe('pour flow (rule 4)', () => {
  it('has no flow while e <= 0, then floor(e * flow / 60) in total', () => {
    const bar = withGlass('pint');
    bar.at(1, { kind: 'pour_start', ingredientId: 'cola' }); // 500 tenths/s.
    bar.until(1 + rules.pour.startDelayTicks + 1); // ticks 1..10 run: e <= 0 for all.
    expect(bar.liquid()).toBe(0);
    for (let e = 1; e <= 30; e++) {
      bar.do();
      expect(bar.state.pour?.pouredTenthsMl).toBe(Math.floor((e * 500) / 60));
      expect(bar.liquid()).toBe(Math.floor((e * 500) / 60));
    }
  });
});

describe('pour_stop and the drip (rule 5)', () => {
  it('rejects not_pouring', () => {
    const bar = withGlass('highball');
    expect(rejected(bar.do({ kind: 'pour_stop' }))).toEqual([{ kind: 'pour_stop', reason: 'not_pouring' }]);
    expect(bar.state.drip).toBeNull();
  });

  it('drips floor(k * dripTenthsMl / dripTicks) after k ticks, then ends', () => {
    const bar = withGlass('highball');
    bar.at(1, { kind: 'pour_start', ingredientId: 'vodka' });
    bar.at(5, { kind: 'pour_stop' }); // stops in the start delay: the pour is 0.
    expect(bar.named('pour_stopped')[0]?.detail).toEqual({ ingredientId: 'vodka', amountTenthsMl: 0 });
    expect(bar.state.pour).toBeNull();
    for (let k = 1; k <= rules.pour.dripTicks; k++) {
      expect(bar.liquid()).toBe(Math.floor((k * rules.pour.dripTenthsMl) / rules.pour.dripTicks));
      if (k < rules.pour.dripTicks) {
        expect(bar.state.drip).toEqual({
          ingredientId: 'vodka',
          stopTick: 5,
          drippedTenthsMl: Math.floor((k * rules.pour.dripTenthsMl) / rules.pour.dripTicks),
          spilledTenthsMl: 0,
        });
        bar.do();
      }
    }
    expect(bar.state.drip).toBeNull();
    expect(bar.liquid()).toBe(rules.pour.dripTenthsMl);
  });
});

describe('contents (rule 6)', () => {
  it('adds to the entry of the same ingredient and keeps the order of the first pour', () => {
    const bar = withGlass('pint');
    pour(bar, 'vodka', 1, 20);
    pour(bar, 'orange-juice', 40, 60);
    pour(bar, 'vodka', 81, 100);
    const ids = bar.state.station.contents.map((c) => c.ingredientId);
    expect(ids).toEqual(['vodka', 'orange-juice']);
    const vodkaOnce = Math.floor(((19 - 1 - 9) * 200) / 60) + 15;
    expect(bar.state.station.contents[0]?.tenthsMl).toBe(vodkaOnce * 2);
    expect(bar.state.station.contents[1]?.tenthsMl).toBe(Math.floor(((59 - 40 - 9) * 350) / 60) + 15);
  });
});

describe('spill (rule 7)', () => {
  it('counts the ice in the free space', () => {
    const bar = withGlass('highball'); // 3500 tenths.
    for (let i = 0; i < 5; i++) bar.do({ kind: 'add_ice' }); // 3000 tenths of ice, 500 free.
    bar.at(10, { kind: 'pour_start', ingredientId: 'cola' }); // 500 tenths/s.
    bar.until(10 + 9 + 70); // e = 69 on the last tick: 575 tenths.
    expect(bar.liquid()).toBe(500);
    expect(bar.state.pour?.spilledTenthsMl).toBe(75);
    // Cola at 200 cents a litre: floor(75 * 200 / 10000) = 1.
    expect(bar.state.stats.spillCents).toBe(1);
  });

  it('rounds the cost down one time on the total spill of a pour', () => {
    // Cola costs 0.02 cents for each tenth. Tick by tick rounding would charge 0 cents.
    const bar = withGlass('shot');
    bar.at(1, { kind: 'pour_start', ingredientId: 'cola' });
    bar.until(1 + 9 + 72 + 1); // e = 72 on the last tick: 600 tenths, full.
    expect(bar.liquid()).toBe(600);
    expect(bar.state.stats.spillCents).toBe(0);
    bar.until(1 + 9 + 132 + 1); // e = 132: 1100 tenths, 500 spilled.
    expect(bar.state.pour?.spilledTenthsMl).toBe(500);
    expect(bar.state.stats.spillCents).toBe(Math.floor((500 * 200) / 10000));
    expect(bar.state.cashCents).toBe(-bar.state.stats.spillCents);
    const spills = bar.named('spill');
    expect(spills.length).toBeGreaterThan(50);
    expect(spills.reduce((s, e) => s + (e.detail.amountTenthsMl as number), 0)).toBe(500);
  });

  it('emits no spill while the liquid fits', () => {
    const bar = withGlass('highball');
    pour(bar, 'vodka', 1, 141);
    expect(bar.named('spill')).toEqual([]);
    expect(bar.state.stats.spillCents).toBe(0);
    expect(bar.state.cashCents).toBe(0);
  });
});

describe('do_method (rule 8)', () => {
  it('rejects no_glass and empty_glass, then appends the method', () => {
    const bar = new Bar();
    expect(rejected(bar.do({ kind: 'do_method', method: 'stir' }))).toEqual([{ kind: 'do_method', reason: 'no_glass' }]);
    bar.do({ kind: 'place_glass', glassId: 'highball' });
    bar.do({ kind: 'add_ice' });
    expect(rejected(bar.do({ kind: 'do_method', method: 'stir' }))).toEqual([{ kind: 'do_method', reason: 'empty_glass' }]);
    pour(bar, 'vodka', 5, 30);
    expect(bar.do({ kind: 'do_method', method: 'stir' }).find((e) => e.name === 'method_done')?.detail).toEqual({ method: 'stir' });
    bar.do({ kind: 'do_method', method: 'shake' });
    expect(bar.state.station.methods).toEqual(['stir', 'shake']);
  });
});

describe('add_garnish (rule 9)', () => {
  it('rejects no_glass, unknown_garnish and garnish_on_glass, then appends', () => {
    const bar = new Bar();
    expect(rejected(bar.do({ kind: 'add_garnish', garnishId: 'lime-wedge' }))).toEqual([{ kind: 'add_garnish', reason: 'no_glass' }]);
    bar.do({ kind: 'place_glass', glassId: 'highball' });
    expect(rejected(bar.do({ kind: 'add_garnish', garnishId: 'umbrella' }))).toEqual([{ kind: 'add_garnish', reason: 'unknown_garnish' }]);
    const ev = bar.do({ kind: 'add_garnish', garnishId: 'lime-wedge' });
    expect(ev.find((e) => e.name === 'garnish_added')?.detail).toEqual({ garnishId: 'lime-wedge' });
    expect(rejected(bar.do({ kind: 'add_garnish', garnishId: 'lime-wedge' }))).toEqual([{ kind: 'add_garnish', reason: 'garnish_on_glass' }]);
    expect(bar.state.station.garnishIds).toEqual(['lime-wedge']);
  });
});

describe('dump (rule 10)', () => {
  it('rejects no_glass', () => {
    const bar = new Bar();
    expect(rejected(bar.do({ kind: 'dump' }))).toEqual([{ kind: 'dump', reason: 'no_glass' }]);
  });

  it('charges the contents to waste, emits the contents and clears the station, the pour and the drip', () => {
    const bar = withGlass('pint');
    bar.do({ kind: 'add_ice' });
    pour(bar, 'vodka', 2, 141); // e = 129 on tick 140: floor(129 * 200 / 60) = 430, then 15 of drip.
    bar.at(160, { kind: 'pour_start', ingredientId: 'orange-juice' });
    bar.at(200, { kind: 'pour_stop' }); // e = 30 on tick 199: 175 tenths.
    expect(bar.state.drip).not.toBeNull();
    const contents = bar.state.station.contents.map((c) => ({ ...c }));
    expect(contents).toEqual([
      { ingredientId: 'vodka', tenthsMl: 445 },
      { ingredientId: 'orange-juice', tenthsMl: 176 }, // 175, then drip k = 1 on tick 200.
    ]);
    const ev = bar.do({ kind: 'dump' });
    expect(ev.find((e) => e.name === 'glass_dumped')?.detail).toEqual({ contents });
    // floor((445 * 2000 + 176 * 300) / 10000) = floor(942800 / 10000) = 94.
    expect(bar.state.stats.wasteCents).toBe(94);
    expect(bar.state.cashCents).toBe(-94);
    expect(bar.state.station).toEqual({ glassId: null, iceScoops: 0, contents: [], methods: [], garnishIds: [] });
    expect(bar.state.pour).toBeNull();
    expect(bar.state.drip).toBeNull();
    bar.until(230);
    expect(bar.liquid()).toBe(0);
  });

  it('clears a pour in progress', () => {
    const bar = withGlass('highball');
    bar.at(1, { kind: 'pour_start', ingredientId: 'vodka' });
    bar.at(50, { kind: 'dump' });
    expect(bar.state.pour).toBeNull();
    expect(bar.state.station.glassId).toBeNull();
    bar.until(70);
    expect(bar.liquid()).toBe(0);
  });
});

describe('takeGlass (rule 11)', () => {
  it('returns a copy of the station and clears the mat, the pour and the drip', () => {
    const bar = withGlass('highball');
    bar.do({ kind: 'add_ice' });
    pour(bar, 'vodka', 2, 60);
    bar.do({ kind: 'do_method', method: 'stir' });
    bar.do({ kind: 'add_garnish', garnishId: 'lime-wedge' });
    bar.at(100, { kind: 'pour_start', ingredientId: 'orange-juice' });
    bar.until(130);
    const before = structuredClone(bar.state.station);
    const s = bar.state;
    const glass = takeGlass(s);
    expect(glass).toEqual(before);
    expect(s.station).toEqual({ glassId: null, iceScoops: 0, contents: [], methods: [], garnishIds: [] });
    expect(s.pour).toBeNull();
    expect(s.drip).toBeNull();
    // The copy shares no arrays with the state.
    glass.contents.push({ ingredientId: 'cola', tenthsMl: 1 });
    expect(s.station.contents).toEqual([]);
    hashState(s);
    hashState(glass);
  });

  it('clears a drip', () => {
    const bar = withGlass('highball');
    bar.at(1, { kind: 'pour_start', ingredientId: 'vodka' });
    bar.at(40, { kind: 'pour_stop' });
    expect(bar.state.drip).not.toBeNull();
    const glass = takeGlass(bar.state);
    expect(glass.glassId).toBe('highball');
    expect(bar.state.drip).toBeNull();
  });
});

describe('determinism', () => {
  it('gives the same hash for the same commands', () => {
    const run = (): string => {
      const bar = withGlass('highball');
      bar.do({ kind: 'add_ice' });
      pour(bar, 'vodka', 5, 140);
      pour(bar, 'orange-juice', 160, 300);
      bar.do({ kind: 'do_method', method: 'stir' });
      return hashState(bar.state);
    };
    expect(run()).toBe(run());
  });
});
