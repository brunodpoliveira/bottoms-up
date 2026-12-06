import { describe, expect, it } from 'vitest';
import { makeText } from '../src/shell/text.ts';
import { formatAmount, formatClock, formatMoney } from '../src/shell/units.ts';

describe('formatAmount', () => {
  it('shows 444 tenths as 44 ml and 1.50 oz', () => {
    expect(formatAmount(444, 'ml')).toBe('44 ml');
    expect(formatAmount(444, 'oz')).toBe('1.50 oz');
  });

  it('shows 5000 tenths as 500 ml and 16.91 oz', () => {
    expect(formatAmount(5000, 'ml')).toBe('500 ml');
    expect(formatAmount(5000, 'oz')).toBe('16.91 oz');
  });

  it('shows 0 as 0 ml and 0.00 oz', () => {
    expect(formatAmount(0, 'ml')).toBe('0 ml');
    expect(formatAmount(0, 'oz')).toBe('0.00 oz');
  });
});

describe('formatMoney', () => {
  const t = makeText({ en: { money: '${amount}', 'money.negative': '-${amount}' } });

  it('uses the money text', () => {
    expect(formatMoney(1234, t)).toBe('$12.34');
    expect(formatMoney(5, t)).toBe('$0.05');
    expect(formatMoney(0, t)).toBe('$0.00');
  });

  it('shows cash below 0 with a minus', () => {
    expect(formatMoney(-500, t)).toBe('-$5.00');
  });
});

describe('formatClock', () => {
  it('gives HH:MM', () => {
    expect(formatClock(1260)).toBe('21:00');
    expect(formatClock(1265)).toBe('21:05');
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(1439)).toBe('23:59');
    expect(formatClock(1440 + 61)).toBe('01:01');
  });
});
