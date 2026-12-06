// The one lookup function for all player text (GDD section 12). Pure: no DOM.

import type { Strings } from '../content/schema.ts';

export type TextVars = Readonly<Record<string, string | number>>;
export type Text = (key: string, vars?: TextVars) => string;

const SLOT = /\{([a-zA-Z0-9_-]+)\}/g;

/**
 * Gives `t(key, vars?)`. It looks in the locale, then in `en`.
 * It fills `{name}` slots from `vars`. A slot with no value stays as it is.
 * A missing key gives `[key]` and does not throw.
 */
export function makeText(strings: Strings, locale = 'en'): Text {
  const table = strings[locale] ?? {};
  const en = strings.en ?? {};
  return (key, vars) => {
    const text = table[key] ?? en[key];
    if (text === undefined) return `[${key}]`;
    if (vars === undefined) return text;
    return text.replace(SLOT, (slot, name: string) => (Object.hasOwn(vars, name) ? String(vars[name]) : slot));
  };
}
