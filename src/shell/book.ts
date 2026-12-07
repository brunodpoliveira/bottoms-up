// The recipe book: the filter, the lines of one recipe, the overlay layout and the book state. Pure: no DOM.
// GDD section 4: an A-Z list and a search box. The clock runs while the book is open (Bruno, round 4).

import type { ContentBundle, Recipe } from '../content/schema.ts';
import type { Units } from './hook.ts';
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

export type BookKind = 'book-close' | 'book-search' | 'book-recipe' | 'book-back';

export interface BookRegion {
  readonly kind: BookKind;
  /** The recipe id of a `book-recipe` row. */
  readonly id?: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * The book sits in the empty area left of the mat (Bruno's playtest, 2026-12-06: the old right-side book hid
 * the contents panel and 3 bottles). It covers no clickable region and no panel of the bar.
 * Two views: the list (search box and recipe names in 2 columns) and one recipe (its lines and a back button).
 */
export const BOOK_PANEL = { x: 16, y: 240, w: 488, h: 216 } as const;

const PAD = 8;
const BTN = 48;
const ROW_H = 48;
const GAP = 4;
const COLS = 2;
const TOP_Y = BOOK_PANEL.y + PAD;
const BODY_Y = TOP_Y + BTN + GAP;
const BODY_H = BOOK_PANEL.y + BOOK_PANEL.h - BODY_Y;
const COL_W = Math.floor((BOOK_PANEL.w - 2 * PAD - (COLS - 1) * GAP) / COLS);
export const BOOK_CLOSE = { x: BOOK_PANEL.x + BOOK_PANEL.w - PAD - BTN, y: TOP_Y, w: BTN, h: BTN } as const;
export const BOOK_SEARCH = { x: BOOK_PANEL.x + PAD, y: TOP_Y, w: BOOK_CLOSE.x - GAP - BOOK_PANEL.x - PAD, h: BTN } as const;
/** The back button of the recipe view, at the place of the search box. */
export const BOOK_BACK = { x: BOOK_PANEL.x + PAD, y: TOP_Y, w: BTN, h: BTN } as const;
/** The box of the lines of the shown recipe. */
export const BOOK_DETAIL = { x: BOOK_PANEL.x + PAD, y: BODY_Y, w: BOOK_PANEL.w - 2 * PAD, h: BODY_H - PAD / 2 } as const;
/** The most rows that the list shows: 2 columns. */
export const BOOK_ROWS = COLS * Math.floor((BODY_H + GAP) / (ROW_H + GAP));

/** The recipe of the recipe view, or null in the list view. One match of the search opens it too. */
export function viewedRecipe(recipes: readonly Recipe[], book: BookState): Recipe | null {
  const list = filterRecipes(recipes, book.query);
  const picked = list.find((r) => r.id === book.selected);
  if (picked) return picked;
  return list.length === 1 && book.query !== '' ? list[0]! : null;
}

/** The clickable regions of the open book. List view: close, search, one row for each shown recipe. Recipe view: close, back. */
export function bookRegions(recipes: readonly Recipe[], book: BookState): BookRegion[] {
  if (viewedRecipe(recipes, book) !== null) {
    return [{ kind: 'book-close', ...BOOK_CLOSE }, { kind: 'book-back', ...BOOK_BACK }];
  }
  const rows = filterRecipes(recipes, book.query).slice(0, BOOK_ROWS);
  return [
    { kind: 'book-close', ...BOOK_CLOSE },
    { kind: 'book-search', ...BOOK_SEARCH },
    ...rows.map((r, i): BookRegion => ({
      kind: 'book-recipe', id: r.id,
      x: BOOK_PANEL.x + PAD + (i % COLS) * (COL_W + GAP), y: BODY_Y + Math.floor(i / COLS) * (ROW_H + GAP), w: COL_W, h: ROW_H,
    })),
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

/** The book after one key, or null when the key does nothing in the book. A key returns to the list view. */
export function bookKey(book: BookState, key: string): BookState | null {
  if (key === 'Backspace') return { query: book.query.slice(0, -1), selected: null };
  if (key.length === 1 && /^[a-z0-9 ]$/i.test(key)) {
    if (book.query.length >= QUERY_MAX) return book;
    // A leading space finds nothing new. Ignore it.
    if (key === ' ' && book.query.length === 0) return book;
    return { query: book.query + key, selected: null };
  }
  return null;
}
