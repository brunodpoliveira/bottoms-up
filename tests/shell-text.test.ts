import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Strings } from '../src/content/schema.ts';
import { makeText } from '../src/shell/text.ts';

const strings: Strings = {
  en: { 'hud.cash': 'Cash: {amount}', 'two.slots': '{a} and {b}', 'only.en': 'English' },
  'pt-BR': { 'hud.cash': 'Caixa: {amount}', 'two.slots': '{a} e {b}' },
};

describe('makeText', () => {
  it('fills the slots', () => {
    const t = makeText(strings);
    expect(t('hud.cash', { amount: '$1.00' })).toBe('Cash: $1.00');
    expect(t('two.slots', { a: 1, b: 'x' })).toBe('1 and x');
  });

  it('keeps a slot with no value', () => {
    expect(makeText(strings)('two.slots', { a: 1 })).toBe('1 and {b}');
  });

  it('gives [key] for a missing key and does not throw', () => {
    const t = makeText(strings);
    expect(t('no.such-key')).toBe('[no.such-key]');
    expect(makeText(strings, 'xx')('no.such-key')).toBe('[no.such-key]');
  });

  it('uses the locale, then en', () => {
    const t = makeText(strings, 'pt-BR');
    expect(t('hud.cash', { amount: 'R$ 1,00' })).toBe('Caixa: R$ 1,00');
    expect(t('only.en')).toBe('English');
  });
});

describe('the en table', () => {
  it('holds every literal key of a t() call in src/shell', () => {
    const en = (JSON.parse(readFileSync('content/strings.json', 'utf8')) as Strings).en ?? {};
    const dir = 'src/shell';
    const used = new Set<string>();
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const src = readFileSync(join(dir, file), 'utf8');
      for (const m of src.matchAll(/\bt\(\s*(['"`])([^'"`]+)\1/g)) used.add(m[2]!);
    }
    expect(used.size).toBeGreaterThan(0);
    const missing = [...used].filter((k) => !(k in en));
    expect(missing).toEqual([]);
  });
});
