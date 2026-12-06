// The recipe book: the filter, the lines of one recipe, the overlay layout and the book state. Pure: no DOM.
// GDD section 4: an A-Z list and a search box. The clock runs while the book is open (Bruno, round 4).

import type { ContentBundle, Recipe } from '../content/schema.ts';
import type { Units } from './hook.ts';
import { LOGICAL_H, LOGICAL_W } from './layout.ts';
import type { Text } from './text.ts';
import { formatAmount } from './units.ts';

/** The book state while the book is open. */
export interface BookState {
  /** The text in the search box. */
  readonly query: string;
  /** The recipe that the player clicked, or null. */
  readonly selected: string | null;
}

/** The longest search text. */
export const QUERY_MAX = 24;

export function openBook(): BookState {
  return { query: '', selected: null };
}

/** The recipes whose name holds the query (case-insensitive), A to Z by name. */
export function filterRecipes(recipes: readonly Recipe[], query: string): Recipe[] {
  const q = query.trim().toLowerCase();
  return recipes
    .filter((r) => r.name.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

/** The lines of one recipe: glass, ice, each ingredient with its amount in the units setting, method and garnish. */
export function recipeLines(recipe: Recipe, content: ContentBundle, units: Units, t: Text): string[] {
  const nameOf = (list: readonly { id: string; name: string }[], id: string): string => list.find((x) => x.id === id)?.name ?? id;
  const lines = [t('book.glass', { glass: nameOf(content.glasses, recipe.glassId) })];
  lines.push(recipe.iceScoops > 0 ? t('book.ice', { scoops: recipe.iceScoops }) : t('book.no-ice'));
  for (const i of recipe.ingredients) {
    lines.push(t('book.ingredient', { name: nameOf(content.ingredients, i.ingredientId), amount: formatAmount(i.amountTenthsMl, units) }));
  }
  // A key from a group and an id. DYNAMIC_KEYS in render.ts lists the group, so a test checks each key.
  const methodKey = 'method.' + recipe.method;
  lines.push(t('book.method', { method: t(methodKey) }));
  lines.push(recipe.garnishId === null ? t('book.no-garnish') : t('book.garnish', { garnish: nameOf(content.garnishes, recipe.garnishId) }));
  return lines;
}

// ---------------------------------------------------------------- the overlay layout

export type BookKind = 'book-close' | 'book-search' | 'book-recipe';

export interface BookRegion {
  readonly kind: BookKind;
  /** The recipe id of a `book-recipe` row. */
  readonly id?: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The book covers the right 40 % of the screen. Clicks outside it reach the bar. */
export const BOOK_PANEL = { x: LOGICAL_W - Math.floor(LOGICAL_W * 0.4), y: 0, w: Math.floor(LOGICAL_W * 0.4), h: LOGICAL_H } as const;

const PAD = 16;
const ROW_H = 48;
const ROW_GAP = 4;
const LIST_W = 200;
export const BOOK_HEADER_H = 64;
export const BOOK_SEARCH = { x: BOOK_PANEL.x + PAD, y: BOOK_HEADER_H + 8, w: BOOK_PANEL.w - 2 * PAD, h: 48 } as const;
export const BOOK_CLOSE = { x: BOOK_PANEL.x + BOOK_PANEL.w - PAD - 48, y: 8, w: 48, h: 48 } as const;
const LIST_Y = BOOK_SEARCH.y + BOOK_SEARCH.h + 16;
/** The strip at the bottom of the book for the key hint. */
const FOOT_H = 40;
/** The box of the lines of the shown recipe, right of the list. */
export const BOOK_DETAIL = { x: BOOK_PANEL.x + PAD + LIST_W + PAD, y: LIST_Y, w: BOOK_PANEL.w - 3 * PAD - LIST_W, h: LOGICAL_H - LIST_Y - FOOT_H } as const;
/** The most rows that the list shows. */
export const BOOK_ROWS = Math.floor((LOGICAL_H - LIST_Y - FOOT_H + ROW_GAP) / (ROW_H + ROW_GAP));

/** The clickable regions of the open book: close, the search box and one row for each shown recipe. */
export function bookRegions(recipes: readonly Recipe[], book: BookState): BookRegion[] {
  const rows = filterRecipes(recipes, book.query).slice(0, BOOK_ROWS);
  return [
    { kind: 'book-close', ...BOOK_CLOSE },
    { kind: 'book-search', ...BOOK_SEARCH },
    ...rows.map((r, i): BookRegion => ({ kind: 'book-recipe', id: r.id, x: BOOK_PANEL.x + PAD, y: LIST_Y + i * (ROW_H + ROW_GAP), w: LIST_W, h: ROW_H })),
  ];
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** True when the point is in the rectangle. The same rule as `contains` of the layout. */
export function inside(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

export function inBook(x: number, y: number): boolean {
  return inside(BOOK_PANEL, x, y);
}

/** The book region at a point, or null. */
export function bookHit(recipes: readonly Recipe[], book: BookState, x: number, y: number): BookRegion | null {
  return bookRegions(recipes, book).find((r) => inside(r, x, y)) ?? null;
}

/** The recipe that the book shows: the selected one if the filter keeps it, else the first in the list. */
export function shownRecipe(recipes: readonly Recipe[], book: BookState): Recipe | null {
  const list = filterRecipes(recipes, book.query);
  return list.find((r) => r.id === book.selected) ?? list[0] ?? null;
}

/** The book after one key, or null when the key does nothing in the book. */
export function bookKey(book: BookState, key: string): BookState | null {
  if (key === 'Backspace') return { ...book, query: book.query.slice(0, -1) };
  if (key.length === 1 && /^[a-z0-9 ]$/i.test(key)) {
    if (book.query.length >= QUERY_MAX) return book;
    // A leading space finds nothing new. Ignore it.
    if (key === ' ' && book.query.length === 0) return book;
    return { ...book, query: book.query + key };
  }
  return null;
}
