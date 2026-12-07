import { describe, expect, it } from 'vitest';
import type { EventName, GameEvent } from '../src/core/index.ts';
import { BANNER_TICKS, popupLife, popupOf, popupsFrom, popupText, POPUP_TICKS, VOMIT_LINES, type Popup } from '../src/shell/feedback.ts';
import { makeText } from '../src/shell/text.ts';
import { loadContext } from '../tools/content.ts';

const t = makeText(loadContext().content.strings);
const ev = (time: number, name: EventName, detail: Record<string, unknown> = {}): GameEvent => ({ time, name, detail });

/** The one popup of one event at its tick. */
function only(e: GameEvent): Popup {
  const list = popupsFrom([e], e.time);
  expect(list).toHaveLength(1);
  return list[0]!;
}

describe('popupsFrom, one test for each event', () => {
  it('drink_graded: the grade word and the score, above the customer', () => {
    const p = only(ev(100, 'drink_graded', { customerId: 4, scorePct: 97, grade: 'perfect', penalties: [] }));
    expect(p).toMatchObject({ kind: 'grade', anchor: 'grade', customerId: 4 });
    expect(popupText(p, t)).toBe('Perfect 97%');
  });

  it('payment: the price and the tip', () => {
    const p = only(ev(100, 'payment', { customerId: 4, price: 800, tip: 240 }));
    expect(p).toMatchObject({ kind: 'payment', anchor: 'payment', customerId: 4 });
    expect(popupText(p, t)).toBe('+$8.00  tip $2.40');
    expect(popupText(only(ev(100, 'payment', { customerId: 4, price: 800, tip: 0 })), t)).toBe('+$8.00');
    expect(popupText(only(ev(100, 'payment', { customerId: 4, price: 0, tip: 120 })), t)).toBe('On the house  tip $1.20');
  });

  it('drink_refused: "sent back" at the payment place, with the waste cost when the bar pays it', () => {
    const p = only(ev(100, 'drink_refused', { customerId: 4, recipeId: 'screwdriver', grade: 'wrong', wasteCents: 0 }));
    expect(p).toMatchObject({ kind: 'refused', anchor: 'payment', customerId: 4 });
    expect(popupText(p, t)).toBe('Sent back! Make it again.');
    expect(popupText(only(ev(100, 'drink_refused', { customerId: 4, recipeId: 'screwdriver', grade: 'bad', wasteCents: 31 })), t)).toBe('Sent back! Waste $0.31');
  });

  it('mood_changed: an up or down mark at the mood bar', () => {
    const up = only(ev(100, 'mood_changed', { customerId: 2, from: 50, to: 75, cause: 'grade' }));
    const down = only(ev(100, 'mood_changed', { customerId: 2, from: 50, to: 48, cause: 'wait' }));
    expect(up).toMatchObject({ kind: 'mood', anchor: 'mood', customerId: 2 });
    expect(popupText(up, t)).toBe('▲ +25');
    expect(popupText(down, t)).toBe('▼ -2');
  });

  it('spill: "spill" at the mat', () => {
    const p = only(ev(100, 'spill', { ingredientId: 'vodka', amountTenthsMl: 12 }));
    expect(p).toMatchObject({ kind: 'spill', anchor: 'mat', customerId: null });
    expect(popupText(p, t).toLowerCase()).toContain('spill');
  });

  it('incident (vomit): a short comic line at the spot', () => {
    const lines = new Set<string>();
    for (let id = 0; id < VOMIT_LINES; id++) {
      const p = only(ev(100, 'incident', { customerId: id, kind: 'vomit' }));
      expect(p).toMatchObject({ kind: 'vomit', anchor: 'spot', customerId: id });
      lines.add(popupText(p, t));
    }
    expect(lines.size).toBe(VOMIT_LINES);
    for (const line of lines) {
      expect(line).not.toContain('[');
      expect(line.length).toBeLessThanOrEqual(40);
    }
  });

  it('customer_left (angry): "walked out", and no popup for the other reasons', () => {
    const p = only(ev(100, 'customer_left', { customerId: 7, reason: 'angry' }));
    expect(p).toMatchObject({ kind: 'walkout', anchor: 'spot', customerId: 7 });
    expect(popupText(p, t).toLowerCase()).toContain('walked out');
    expect(popupsFrom([ev(100, 'customer_left', { customerId: 7, reason: 'done' })], 100)).toEqual([]);
    expect(popupsFrom([ev(100, 'customer_left', { customerId: 7, reason: 'sick' })], 100)).toEqual([]);
  });

  it('last_call: a banner for 3 s', () => {
    const p = only(ev(17100, 'last_call', { tick: 17100 }));
    expect(p).toMatchObject({ kind: 'last_call', anchor: 'banner' });
    expect(p.endTick - p.startTick).toBe(180);
    expect(popupText(p, t)).not.toContain('[');
  });

  it('command_rejected: the reason as a hint at the pointer', () => {
    const p = only(ev(100, 'command_rejected', { kind: 'add_ice', reason: 'no_glass' }));
    expect(p).toMatchObject({ kind: 'rejected', anchor: 'pointer' });
    expect(popupText(p, t)).toBe('Put a glass on the mat first');
    expect(popupText(only(ev(100, 'command_rejected', { kind: 'serve', reason: 'some_new_reason' })), t)).toBe('Not now');
    // A release after a rejected pour start gives not_pouring. It shows nothing.
    expect(popupsFrom([ev(100, 'command_rejected', { kind: 'pour_stop', reason: 'not_pouring' })], 100)).toEqual([]);
  });
});

describe('popup time', () => {
  it('ends 90 ticks after its event, 180 for last_call', () => {
    expect(POPUP_TICKS).toBe(90);
    expect(BANNER_TICKS).toBe(180);
    const grade = ev(1000, 'drink_graded', { customerId: 1, scorePct: 90, grade: 'good', penalties: [] });
    expect(only(grade).endTick).toBe(1090);
    expect(popupsFrom([grade], 1089)).toHaveLength(1);
    expect(popupsFrom([grade], 1090)).toEqual([]);
    const call = ev(1000, 'last_call', { tick: 1000 });
    expect(only(call).endTick).toBe(1180);
    expect(popupsFrom([call], 1179)).toHaveLength(1);
    expect(popupsFrom([call], 1180)).toEqual([]);
  });

  it('shows no popup before its event tick', () => {
    expect(popupsFrom([ev(1000, 'spill', { ingredientId: 'gin', amountTenthsMl: 5 })], 999)).toEqual([]);
  });

  it('fades from 1 at the start to 0 at the end', () => {
    const p = only(ev(0, 'spill', { ingredientId: 'gin', amountTenthsMl: 5 }));
    expect(popupLife(p, 0)).toBe(1);
    expect(popupLife(p, 45)).toBeCloseTo(0.5);
    expect(popupLife(p, 90)).toBe(0);
  });
});

describe('popup keys', () => {
  it('keeps one popup for each key: the newest event wins', () => {
    const list = popupsFrom([
      ev(10, 'spill', { ingredientId: 'gin', amountTenthsMl: 5 }),
      ev(11, 'spill', { ingredientId: 'gin', amountTenthsMl: 6 }),
      ev(11, 'mood_changed', { customerId: 1, from: 50, to: 48, cause: 'wait' }),
      ev(12, 'mood_changed', { customerId: 2, from: 50, to: 48, cause: 'wait' }),
    ], 20);
    expect(list.map((p) => p.key).sort()).toEqual(['mat', 'mood:1', 'mood:2']);
    expect(list.find((p) => p.key === 'mat')?.startTick).toBe(11);
  });

  it('gives one popup for the grade and one for the payment of one serve', () => {
    const list = popupsFrom([
      ev(50, 'drink_served', { customerId: 3, recipeId: 'screwdriver', comp: false }),
      ev(50, 'drink_graded', { customerId: 3, scorePct: 100, grade: 'perfect', penalties: [] }),
      ev(50, 'mood_changed', { customerId: 3, from: 60, to: 85, cause: 'grade' }),
      ev(50, 'payment', { customerId: 3, price: 800, tip: 300 }),
    ], 60);
    expect(list.map((p) => p.kind)).toEqual(['grade', 'mood', 'payment']);
  });

  it('gives no popup for the other events', () => {
    for (const name of ['glass_placed', 'ice_added', 'pour_started', 'pour_stopped', 'drink_served', 'customer_arrived', 'spot_cleaned'] as const) {
      expect(popupOf(ev(5, name, { customerId: 1 }))).toBeNull();
    }
    expect(popupOf(ev(5, 'mood_changed', { customerId: 1, from: 50, to: 50 }))).toBeNull();
  });
});
