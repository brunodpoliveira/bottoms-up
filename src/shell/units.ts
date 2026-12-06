// Display formats for amounts, money and the bar clock. Pure: no DOM.
// The core stores amounts in tenths of a millilitre and money in cents (CONTRACT section 6).

import type { Units } from './hook.ts';
import type { Text } from './text.ts';

/** 1 oz is 29.5735 ml (GDD section 5). */
export const ML_PER_OZ = 29.5735;

/** `44 ml` (whole ml) or `1.50 oz` (2 decimals). Both show the same stored amount. */
export function formatAmount(tenthsMl: number, units: Units): string {
  if (units === 'oz') return `${(tenthsMl / 10 / ML_PER_OZ).toFixed(2)} oz`;
  return `${Math.round(tenthsMl / 10)} ml`;
}

/** `$12.34` from the `money` text. Cash below 0 uses `money.negative`. */
export function formatMoney(cents: number, t: Text): string {
  const abs = Math.abs(cents);
  const amount = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
  return cents < 0 ? t('money.negative', { amount }) : t('money', { amount });
}

/** `HH:MM` from minutes after midnight. */
export function formatClock(minute: number): string {
  const m = ((Math.floor(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
