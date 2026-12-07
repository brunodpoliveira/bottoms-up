// Short popups after each action. Pure: no DOM.
// Feedback starts from core events only (CLAUDE.md, rule 4, and CONTRACT section 7).

import type { GameEvent } from '../core/index.ts';
import type { Text } from './text.ts';
import { formatMoney } from './units.ts';

/** A popup shows for 1.5 s. */
export const POPUP_TICKS = 90;
/** The last call banner shows for 3 s. */
export const BANNER_TICKS = 180;
/** The number of comic lines for a vomit incident (`feedback.vomit.0` and up). */
export const VOMIT_LINES = 3;

export type PopupKind = 'grade' | 'payment' | 'refused' | 'mood' | 'spill' | 'vomit' | 'walkout' | 'last_call' | 'rejected';

/**
 * Where the renderer draws a popup.
 * `grade`, `payment`, `mood` and `spot` are at the customer (`customerId`).
 * `mat` is at the mat. `pointer` is at the mouse. `banner` is the last call banner.
 */
export type Anchor = 'grade' | 'payment' | 'mood' | 'spot' | 'mat' | 'pointer' | 'banner';

export interface Popup {
  readonly kind: PopupKind;
  readonly anchor: Anchor;
  readonly customerId: number | null;
  /** The position key. One popup for each key: the newest event wins. */
  readonly key: string;
  readonly startTick: number;
  /** The first tick with no popup. */
  readonly endTick: number;
  /** The values of the text: a grade, a score, money in cents, a mood change, a reason or a line number. */
  readonly vars: Readonly<Record<string, string | number>>;
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** The popup of one event, or null for an event with no popup. */
export function popupOf(e: GameEvent): Popup | null {
  const d = e.detail;
  const id = typeof d.customerId === 'number' ? d.customerId : null;
  const make = (kind: PopupKind, anchor: Anchor, vars: Popup['vars'] = {}, ticks = POPUP_TICKS): Popup => ({
    kind, anchor, customerId: id, key: id === null ? anchor : `${anchor}:${id}`, startTick: e.time, endTick: e.time + ticks, vars,
  });
  switch (e.name) {
    case 'drink_graded':
      return make('grade', 'grade', { grade: String(d.grade), score: num(d.scorePct) });
    case 'payment':
      return make('payment', 'payment', { price: num(d.price), tip: num(d.tip) });
    case 'drink_refused':
      return make('refused', 'payment', { waste: num(d.wasteCents) });
    case 'mood_changed': {
      const delta = num(d.to) - num(d.from);
      return delta === 0 ? null : make('mood', 'mood', { delta });
    }
    case 'spill':
      return make('spill', 'mat', { amount: num(d.amountTenthsMl) });
    case 'incident':
      return d.kind === 'vomit' ? make('vomit', 'spot', { line: (id ?? 0) % VOMIT_LINES }) : null;
    case 'customer_left':
      return d.reason === 'angry' ? make('walkout', 'spot') : null;
    case 'last_call':
      return make('last_call', 'banner', {}, BANNER_TICKS);
    case 'command_rejected':
      // A release after a rejected pour start gives `not_pouring`. The first reason is the useful one.
      return d.reason === 'not_pouring' ? null : make('rejected', 'pointer', { reason: String(d.reason) });
    default:
      return null;
  }
}

/**
 * The popups that show at `tick`, from the recent events (oldest first).
 * A popup shows from its event tick until `endTick`. A newer event at the same key replaces the older popup.
 */
export function popupsFrom(events: readonly GameEvent[], tick: number): Popup[] {
  const byKey = new Map<string, Popup>();
  for (const e of events) {
    if (e.time > tick || e.time + BANNER_TICKS <= tick) continue;
    const p = popupOf(e);
    if (p === null || tick >= p.endTick) continue;
    byKey.delete(p.key);
    byKey.set(p.key, p);
  }
  return [...byKey.values()];
}

/** The text of a popup. Money uses the `money` text. */
export function popupText(p: Popup, t: Text): string {
  const v = p.vars;
  const money = (cents: string | number | undefined): string => formatMoney(num(cents), t);
  // Keys from a group and an id. DYNAMIC_KEYS in render.ts lists the groups, so a test checks each key.
  const gradeKey = 'grade.' + String(v.grade);
  const vomitKey = 'feedback.vomit.' + String(num(v.line));
  switch (p.kind) {
    case 'grade':
      return t('feedback.grade', { grade: t(gradeKey), score: v.score ?? 0 });
    case 'payment': {
      const tip = num(v.tip);
      if (num(v.price) === 0) return tip > 0 ? t('feedback.comp-tip', { tip: money(tip) }) : t('feedback.comp');
      return tip > 0 ? t('feedback.paid-tip', { price: money(v.price), tip: money(tip) }) : t('feedback.paid', { price: money(v.price) });
    }
    case 'refused':
      return num(v.waste) > 0 ? t('feedback.refused-waste', { waste: money(v.waste) }) : t('feedback.refused');
    case 'mood':
      return num(v.delta) > 0 ? t('feedback.mood-up', { delta: num(v.delta) }) : t('feedback.mood-down', { delta: num(v.delta) });
    case 'spill':
      return t('feedback.spill');
    case 'vomit':
      return t(vomitKey);
    case 'walkout':
      return t('feedback.walkout');
    case 'last_call':
      return t('feedback.last-call');
    case 'rejected': {
      const key = `hint.${v.reason}`;
      const s = t(key);
      return s === `[${key}]` ? t('hint.rejected') : s;
    }
  }
}

/** The share of the popup time that is left, from 1 at the start to 0 at the end. */
export function popupLife(p: Popup, tick: number): number {
  const total = p.endTick - p.startTick;
  return total <= 0 ? 0 : Math.max(0, Math.min(1, (p.endTick - tick) / total));
}
