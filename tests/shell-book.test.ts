import { describe, expect, it } from 'vitest';
import {
  BOOK_PANEL, bookHit, bookKey, bookRegions, filterRecipes, inBook, openBook, QUERY_MAX, recipeLines, shownRecipe, viewedRecipe,
} from '../src/shell/book.ts';
import { computeLayout } from '../src/shell/layout.ts';
import { makeText } from '../src/shell/text.ts';
import { loadContext } from '../tools/content.ts';

const content = loadContext().content;
const t = makeText(content.strings);
const recipes = content.recipes;
const byId = (id: string) => recipes.find((r) => r.id === id)!;

describe('filterRecipes', () => {
  it('gives the 5 recipes A to Z for an empty query', () => {
    expect(filterRecipes(recipes, '').map((r) => r.name)).toEqual(['Cuba Libre', 'Draft Beer', 'Gin and Tonic', 'Screwdriver', 'Tequila Shot']);
  });

  it('gives Gin and Tonic only for "ton"', () => {
    expect(filterRecipes(recipes, 'ton').map((r) => r.id)).toEqual(['gin-and-tonic']);
  });

  it('ignores the case of the query', () => {
    expect(filterRecipes(recipes, 'SCREW').map((r) => r.id)).toEqual(['screwdriver']);
  });

  it('gives no recipe when nothing matches, and does not change the content', () => {
    const before = recipes.map((r) => r.id);
    expect(filterRecipes(recipes, 'zzz')).toEqual([]);
    expect(recipes.map((r) => r.id)).toEqual(before);
  });
});

describe('recipeLines', () => {
  it('shows 44 ml vodka in ml and 1.50 oz vodka in oz for the Screwdriver', () => {
    const ml = recipeLines(byId('screwdriver'), content, 'ml', t);
    const oz = recipeLines(byId('screwdriver'), content, 'oz', t);
    expect(ml.some((l) => l.includes('Vodka') && l.includes('44 ml'))).toBe(true);
    expect(oz.some((l) => l.includes('Vodka') && l.includes('1.50 oz'))).toBe(true);
  });

  it('gives glass, ice, each ingredient, method and garnish in that order', () => {
    const lines = recipeLines(byId('cuba-libre'), content, 'ml', t);
    expect(lines).toEqual(['Glass: Tall Collins', 'Ice: 2 scoops', '44 ml Rum', '118 ml Cola', 'Method: Build', 'Garnish: Lime Wedge']);
    expect(recipeLines(byId('tequila-shot'), content, 'ml', t)).toEqual(['Glass: Shot', 'No ice', '44 ml Tequila', 'Method: Build', 'No garnish']);
  });

  it('has a text for each line of each recipe in both units', () => {
    for (const r of recipes) {
      for (const units of ['ml', 'oz'] as const) {
        expect(recipeLines(r, content, units, t).filter((l) => l.includes('['))).toEqual([]);
      }
    }
  });
});

describe('the book overlay', () => {
  it('covers no clickable region and no panel of the bar (playtest 2026-12-06)', () => {
    const layout = computeLayout(content);
    for (const reg of [...layout.regions, ...layout.panels]) {
      const overlap = reg.x < BOOK_PANEL.x + BOOK_PANEL.w && BOOK_PANEL.x < reg.x + reg.w
        && reg.y < BOOK_PANEL.y + BOOK_PANEL.h && BOOK_PANEL.y < reg.y + reg.h;
      expect(overlap, `${reg.kind} ${reg.id ?? reg.index ?? ''}`).toBe(false);
    }
    expect(inBook(BOOK_PANEL.x - 1, BOOK_PANEL.y + 10)).toBe(false);
    expect(inBook(BOOK_PANEL.x, BOOK_PANEL.y + 10)).toBe(true);
  });

  it('lists every recipe A to Z with a search box and a close button, all inside the panel', () => {
    const regions = bookRegions(recipes, openBook());
    expect(regions.filter((r) => r.kind === 'book-recipe').map((r) => r.id)).toEqual(filterRecipes(recipes, '').map((r) => r.id));
    expect(regions.filter((r) => r.kind === 'book-close')).toHaveLength(1);
    expect(regions.filter((r) => r.kind === 'book-search')).toHaveLength(1);
    for (const r of regions) {
      expect(r.x).toBeGreaterThanOrEqual(BOOK_PANEL.x);
      expect(r.y).toBeGreaterThanOrEqual(BOOK_PANEL.y);
      expect(r.x + r.w).toBeLessThanOrEqual(BOOK_PANEL.x + BOOK_PANEL.w);
      expect(r.y + r.h).toBeLessThanOrEqual(BOOK_PANEL.y + BOOK_PANEL.h);
      expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(48);
    }
  });

  it('shows one recipe after a click on its row or when the search leaves one match', () => {
    expect(viewedRecipe(recipes, openBook())).toBeNull();
    expect(viewedRecipe(recipes, { query: '', selected: 'screwdriver' })?.id).toBe('screwdriver');
    expect(viewedRecipe(recipes, { query: 'scr', selected: null })?.id).toBe('screwdriver');
    const regions = bookRegions(recipes, { query: '', selected: 'screwdriver' });
    expect(regions.map((r) => r.kind).sort()).toEqual(['book-back', 'book-close']);
  });

  it('returns to the list on a key', () => {
    expect(bookKey({ query: '', selected: 'screwdriver' }, 'g')).toEqual({ query: 'g', selected: null });
    expect(bookKey({ query: 'g', selected: 'gin-and-tonic' }, 'Backspace')).toEqual({ query: '', selected: null });
  });

  it('shows the rows of the filter only', () => {
    const rows = bookRegions(recipes, { query: 'i', selected: null }).filter((r) => r.kind === 'book-recipe');
    expect(rows.map((r) => r.id)).toEqual(filterRecipes(recipes, 'i').map((r) => r.id));
    const row = rows[0]!;
    expect(bookHit(recipes, { query: 'i', selected: null }, row.x + 2, row.y + 2)?.id).toBe(row.id);
  });

  it('shows the selected recipe, else the first in the list', () => {
    expect(shownRecipe(recipes, openBook())?.id).toBe('cuba-libre');
    expect(shownRecipe(recipes, { query: '', selected: 'screwdriver' })?.id).toBe('screwdriver');
    expect(shownRecipe(recipes, { query: 'beer', selected: 'screwdriver' })?.id).toBe('draft-beer');
    expect(shownRecipe(recipes, { query: 'zzz', selected: null })).toBeNull();
  });
});

describe('bookKey', () => {
  it('types letters (the r key too), deletes with Backspace and ignores other keys', () => {
    let b = openBook();
    for (const k of ['t', 'o', 'r']) b = bookKey(b, k)!;
    expect(b.query).toBe('tor');
    expect(bookKey(b, 'Backspace')!.query).toBe('to');
    expect(bookKey(openBook(), 'Backspace')!.query).toBe('');
    expect(bookKey(b, 'Shift')).toBeNull();
    expect(bookKey(b, 'ArrowUp')).toBeNull();
  });

  it('keeps the query at QUERY_MAX letters and ignores a leading space', () => {
    let b = openBook();
    expect(bookKey(b, ' ')!.query).toBe('');
    for (let i = 0; i < QUERY_MAX + 5; i++) b = bookKey(b, 'a')!;
    expect(b.query).toHaveLength(QUERY_MAX);
  });
});
