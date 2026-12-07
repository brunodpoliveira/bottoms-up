import { describe, expect, it } from 'vitest';
import { testBundle } from './helpers/bundle.ts';
import {
  barMinute,
  createGame,
  hashState,
  shiftTick,
  step,
  type Command,
  type GameEvent,
  type GameState,
  type StepContext,
} from '../src/core/index.ts';

const content = testBundle();
const ctx: StepContext = { content };
const shift = content.rules.shift;

/** Plays a whole shift with no commands. Returns the final state and every event. */
function playShift(seed: number): { state: GameState; events: GameEvent[] } {
  let state = createGame({ seed }, ctx);
  const events: GameEvent[] = [];
  for (let i = 0; i < shift.lengthTicks; i++) {
    const result = step(state, [], ctx);
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}

const full = playShift(3);

describe('a full shift with no commands', () => {
  it('emits last_call once, at tick 17100', () => {
    const calls = full.events.filter((e) => e.name === 'last_call');
    expect(shift.lastCallTick).toBe(17100);
    expect(calls).toEqual([{ time: 17100, name: 'last_call', detail: { tick: 17100 } }]);
  });

  it('emits shift_ended once, at tick 17999, with the stats', () => {
    const ended = full.events.filter((e) => e.name === 'shift_ended');
    expect(ended).toHaveLength(1);
    expect(ended[0]!.time).toBe(17999);
    const s = full.state.stats;
    expect(ended[0]!.detail).toEqual({
      cashCents: full.state.cashCents,
      revenueCents: s.revenueCents,
      tipsCents: s.tipsCents,
      served: s.served,
      grades: s.grades,
      walkouts: s.walkouts,
      refused: s.refused,
      incidents: s.incidents,
      spillCents: s.spillCents,
      wasteCents: s.wasteCents,
      cleaningCents: s.cleaningCents,
      comps: s.comps,
    });
  });

  it('ends in phase closed at tick 18000', () => {
    expect(full.state.phase).toBe('closed');
    expect(full.state.tick).toBe(shift.lengthTicks);
  });

  it('had customers, and none arrived after last call', () => {
    const arrivals = full.events.filter((e) => e.name === 'customer_arrived');
    expect(arrivals.length).toBeGreaterThan(0);
    expect(arrivals.every((e) => e.time < shift.lastCallTick)).toBe(true);
    // With no service, every customer walks out at mood 0.
    expect(full.state.stats.walkouts).toBeGreaterThan(0);
    expect(full.state.stats.served).toBe(0);
  });

  it('emits shift_ended as the last event', () => {
    expect(full.events.at(-1)!.name).toBe('shift_ended');
  });

  it('rejects every command after closing with shift_closed', () => {
    const commands: Command[] = [
      { kind: 'place_glass', glassId: 'highball' },
      { kind: 'add_ice' },
      { kind: 'pour_start', ingredientId: 'vodka' },
      { kind: 'pour_stop' },
      { kind: 'do_method', method: 'stir' },
      { kind: 'add_garnish', garnishId: 'lime-wedge' },
      { kind: 'serve', customerId: 1, comp: false },
      { kind: 'dump' },
      { kind: 'clean_spot', spot: 0 },
    ];
    const { state, events } = step(full.state, commands, ctx);
    expect(events).toEqual(
      commands.map((c) => ({ time: shift.lengthTicks, name: 'command_rejected', detail: { kind: c.kind, reason: 'shift_closed' } })),
    );
    expect(state.phase).toBe('closed');
    expect(state.station).toEqual(full.state.station);
  });

  it('emits nothing more on later ticks', () => {
    let state = full.state;
    for (let i = 0; i < 120; i++) {
      const result = step(state, [{ kind: 'noop' }], ctx);
      expect(result.events).toEqual([]);
      state = result.state;
    }
    expect(state.phase).toBe('closed');
  });

  it('gives the same hash for the same seed', () => {
    expect(hashState(playShift(3).state)).toBe(hashState(full.state));
  });
});

describe('shiftTick', () => {
  function at(tick: number, phase: GameState['phase'] = 'open'): { state: GameState; events: GameEvent[] } {
    const state = createGame({ seed: 1 }, ctx);
    state.tick = tick;
    state.phase = phase;
    const events: GameEvent[] = [];
    shiftTick(state, ctx, events);
    return { state, events };
  }

  it('does nothing before last call', () => {
    const { state, events } = at(shift.lastCallTick - 1);
    expect(events).toEqual([]);
    expect(state.phase).toBe('open');
  });

  it('sets last_call at lastCallTick', () => {
    const { state, events } = at(shift.lastCallTick);
    expect(state.phase).toBe('last_call');
    expect(events.map((e) => e.name)).toEqual(['last_call']);
  });

  it('does not emit last_call when the phase is not open', () => {
    expect(at(shift.lastCallTick, 'closed').events).toEqual([]);
  });

  it('closes at lengthTicks - 1, also from phase open', () => {
    const { state, events } = at(shift.lengthTicks - 1);
    expect(state.phase).toBe('closed');
    expect(events.map((e) => e.name)).toEqual(['shift_ended']);
  });

  it('copies the grades into shift_ended', () => {
    const { state, events } = at(shift.lengthTicks - 1, 'last_call');
    state.stats.grades.perfect = 9;
    expect((events[0]!.detail as { grades: Record<string, number> }).grades.perfect).toBe(0);
  });
});

describe('barMinute (rule 8)', () => {
  it('opens at 21:00', () => {
    expect(barMinute(0, ctx)).toBe(21 * 60);
    expect(barMinute(59, ctx)).toBe(21 * 60);
    expect(barMinute(60, ctx)).toBe(21 * 60 + 1);
  });

  it('shows last call at 01:45 and the end at 02:00', () => {
    expect(barMinute(shift.lastCallTick, ctx)).toBe(1 * 60 + 45);
    expect(barMinute(shift.lengthTicks - 1, ctx)).toBe(1 * 60 + 59);
    expect(barMinute(shift.lengthTicks, ctx)).toBe(2 * 60);
  });

  it('wraps at midnight', () => {
    expect(barMinute(180 * 60 - 1, ctx)).toBe(1439);
    expect(barMinute(180 * 60, ctx)).toBe(0);
  });
});
