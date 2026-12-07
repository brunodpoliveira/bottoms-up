// The mouse and key input of the bar: a pure state machine. No DOM.
// It reads GameState and never changes it. It gives core commands and shell UI actions.
// GDD section 4 gives the controls.

import type { Recipe } from '../content/schema.ts';
import type { Command, GameState } from '../core/index.ts';
import { bookHit, bookKey, inBook, openBook, type BookState } from './book.ts';
import { contains, hitTest, LOGICAL_H, LOGICAL_W, type Layer, type Layout, type Region } from './layout.ts';

export type InputEvent =
  | { readonly type: 'down' | 'up' | 'move'; readonly button: number; readonly x: number; readonly y: number }
  | { readonly type: 'key'; readonly key: string };

/** Shell actions that do not touch the core. */
export type UiAction = 'toggle_book' | 'close' | 'toggle_units' | 'new_shift';

/** The right-click menu of one customer. `x, y` is its top-left corner. */
export interface CustomerMenu {
  readonly customerId: number;
  readonly x: number;
  readonly y: number;
}

export interface InputState {
  /** The last pointer position in logical pixels. */
  readonly pointer: { readonly x: number; readonly y: number };
  /** True after a pour_start, until the next left up. */
  readonly pouring: boolean;
  /** True while the player drags the glass from the mat. */
  readonly dragging: boolean;
  readonly menu: CustomerMenu | null;
  /** The customer whose next drink is free ("On the house"), or null. */
  readonly compFor: number | null;
  /** The recipe book while it is open, else null. */
  readonly book: BookState | null;
}

export interface InputResult {
  readonly input: InputState;
  readonly commands: Command[];
  readonly ui: UiAction[];
}

export const MENU_ITEM = { id: 'on-the-house', w: 200, h: 48 } as const;

export function initialInput(): InputState {
  return { pointer: { x: 0, y: 0 }, pouring: false, dragging: false, menu: null, compFor: null, book: null };
}

/** The item regions of the open menu. Empty when no menu is open. */
export function menuRegions(input: InputState): Region[] {
  const m = input.menu;
  if (m === null) return [];
  return [{ kind: 'menu-item', id: MENU_ITEM.id, x: m.x, y: m.y, w: MENU_ITEM.w, h: MENU_ITEM.h }];
}

/** The layer that takes clicks: the summary screen after the shift, else the bar. */
export function layerOf(game: GameState): Layer {
  return game.phase === 'closed' ? 'summary' : 'bar';
}

const LEFT = 0;
const RIGHT = 2;

/**
 * One pointer or key event. `recipes` gives the rows of the open book.
 * While the book is open, it takes the clicks inside its panel and the keys. Clicks outside it reach the bar.
 */
export function handleInput(input: InputState, ev: InputEvent, layout: Layout, game: GameState, recipes: readonly Recipe[] = []): InputResult {
  if (ev.type === 'key') return onKey(input, ev.key);
  const moved: InputState = { ...input, pointer: { x: ev.x, y: ev.y } };
  if (ev.type === 'move') return result(moved);
  if (layerOf(game) === 'summary') {
    const hit = hitTest(layout, ev.x, ev.y, 'summary');
    const done = { ...moved, pouring: false, dragging: false, menu: null };
    return result(done, [], ev.type === 'down' && ev.button === LEFT && hit?.kind === 'new-shift' ? ['new_shift'] : []);
  }
  return ev.type === 'down' ? onDown(moved, ev.button, ev.x, ev.y, layout, game, recipes) : onUp(moved, ev.button, ev.x, ev.y, layout, game);
}

function onKey(input: InputState, key: string): InputResult {
  // Escape closes the menu and the book.
  if (key === 'Escape') return result({ ...input, menu: null, book: null }, [], ['close']);
  if (input.book !== null) {
    // While the book is open, letter keys (the r key too) and Backspace edit the search text.
    const book = bookKey(input.book, key);
    return result(book === null ? input : { ...input, book });
  }
  if (key === 'r' || key === 'R') return result({ ...input, book: openBook() }, [], ['toggle_book']);
  return result(input);
}

function onDown(input: InputState, button: number, x: number, y: number, layout: Layout, game: GameState, recipes: readonly Recipe[]): InputResult {
  // An open menu takes the next click: on its item it arms the free drink, elsewhere it only closes.
  if (input.menu !== null) {
    const item = menuRegions(input).find((r) => contains(r, x, y));
    const armed = item !== undefined && button === LEFT ? input.menu.customerId : input.compFor;
    return result({ ...input, menu: null, compFor: armed });
  }
  if (input.book !== null && inBook(x, y)) return onBookDown(input, input.book, button, x, y, recipes);
  const hit = hitTest(layout, x, y, 'bar');
  if (hit === null) return result(input);
  if (button === RIGHT) return onRightDown(input, hit, x, y, game);
  if (button !== LEFT) return result(input);

  const glassOnMat = game.station.glassId !== null;
  switch (hit.kind) {
    case 'glass':
      return glassOnMat || hit.id === undefined ? result(input) : result(input, [{ kind: 'place_glass', glassId: hit.id }]);
    case 'ice':
      return result(input, [{ kind: 'add_ice' }]);
    case 'bottle':
      return hit.id === undefined ? result(input) : result({ ...input, pouring: true }, [{ kind: 'pour_start', ingredientId: hit.id }]);
    case 'method':
      return hit.id === 'stir' || hit.id === 'shake' || hit.id === 'blend' ? result(input, [{ kind: 'do_method', method: hit.id }]) : result(input);
    case 'garnish':
      return hit.id === undefined ? result(input) : result(input, [{ kind: 'add_garnish', garnishId: hit.id }]);
    case 'sink':
      return result(input, [{ kind: 'dump' }]);
    case 'mat':
      return result({ ...input, dragging: glassOnMat });
    case 'customer':
      return onCustomer(input, hit, game);
    case 'book':
      return result({ ...input, book: input.book === null ? openBook() : null }, [], ['toggle_book']);
    case 'units':
      return result(input, [], ['toggle_units']);
    default:
      return result(input);
  }
}

/** A click inside the open book. It never gives a core command. */
function onBookDown(input: InputState, book: BookState, button: number, x: number, y: number, recipes: readonly Recipe[]): InputResult {
  if (button !== LEFT) return result(input);
  const hit = bookHit(recipes, book, x, y);
  if (hit?.kind === 'book-close') return result({ ...input, book: null }, [], ['close']);
  if (hit?.kind === 'book-recipe' && hit.id !== undefined) return result({ ...input, book: { ...book, selected: hit.id } });
  if (hit?.kind === 'book-back') return result({ ...input, book: { query: '', selected: null } });
  return result(input);
}

function onRightDown(input: InputState, hit: Region, x: number, y: number, game: GameState): InputResult {
  const customer = hit.kind === 'customer' ? customerAt(game, hit.index) : undefined;
  if (customer === undefined) return result(input);
  const menu = { customerId: customer.id, x: clamp(x, 0, LOGICAL_W - MENU_ITEM.w), y: clamp(y, 0, LOGICAL_H - MENU_ITEM.h) };
  return result({ ...input, menu });
}

function onUp(input: InputState, button: number, x: number, y: number, layout: Layout, game: GameState): InputResult {
  if (button !== LEFT) return result(input);
  const commands: Command[] = [];
  let next: InputState = input;
  if (input.pouring || game.pour !== null) {
    commands.push({ kind: 'pour_stop' });
    next = { ...next, pouring: false };
  }
  if (input.dragging) {
    next = { ...next, dragging: false };
    // A drop on the open book serves nobody.
    const hit = input.book !== null && inBook(x, y) ? null : hitTest(layout, x, y, 'bar');
    if (hit?.kind === 'customer' && game.station.glassId !== null) {
      const served = serveTo(next, hit, game);
      return result(served.input, [...commands, ...served.commands]);
    }
  }
  return result(next, commands);
}

/** A left click on a customer region: serve with a glass on the mat, or clean an empty dirty spot. */
function onCustomer(input: InputState, hit: Region, game: GameState): InputResult {
  const customer = customerAt(game, hit.index);
  if (customer === undefined) {
    const spot = hit.index === undefined ? undefined : game.spots[hit.index];
    return spot?.dirty === true && hit.index !== undefined ? result(input, [{ kind: 'clean_spot', spot: hit.index }]) : result(input);
  }
  return game.station.glassId === null ? result(input) : serveTo(input, hit, game);
}

function serveTo(input: InputState, hit: Region, game: GameState): InputResult {
  const customer = customerAt(game, hit.index);
  if (customer === undefined) return result(input);
  const comp = input.compFor === customer.id && !customer.compUsed;
  const next = input.compFor === customer.id ? { ...input, compFor: null } : input;
  return result(next, [{ kind: 'serve', customerId: customer.id, comp }]);
}

function customerAt(game: GameState, spot: number | undefined) {
  if (spot === undefined) return undefined;
  const id = game.spots[spot]?.customerId;
  return id === null || id === undefined ? undefined : game.customers.find((c) => c.id === id);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function result(input: InputState, commands: Command[] = [], ui: UiAction[] = []): InputResult {
  return { input, commands, ui };
}
