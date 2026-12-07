import { describe, expect, it } from 'vitest';
import { createGame, snapshot, type Customer, type GameState, type StepContext } from '../src/core/index.ts';
import { handleInput, initialInput, menuRegions, type InputEvent, type InputState } from '../src/shell/input.ts';
import { computeLayout, type Region } from '../src/shell/layout.ts';
import { BOOK_PANEL, bookRegions, inBook } from '../src/shell/book.ts';
import { loadContext } from '../tools/content.ts';

const ctx: StepContext = loadContext();
const content = ctx.content;
const layout = computeLayout(content);

const at = (kind: Region['kind'], key?: string | number): Region => {
  const r = layout.regions.find((x) => x.kind === kind && (key === undefined || x.id === key || x.index === key));
  if (!r) throw new Error(`no region ${kind} ${key}`);
  return r;
};
/** A layout region, a menu item or a book region. */
type Box = Pick<Region, 'x' | 'y' | 'w' | 'h'>;
const mid = (r: Box) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const down = (r: Box, button = 0): InputEvent => ({ type: 'down', button, ...mid(r) });
const up = (r: Box, button = 0): InputEvent => ({ type: 'up', button, ...mid(r) });
const key = (k: string): InputEvent => ({ type: 'key', key: k });

/** A new game. The test sets the state fields that it needs; the shell never does. */
function game(set: (g: GameState) => void = () => {}): GameState {
  const g = createGame({ seed: 1 }, ctx);
  set(g);
  return g;
}

function seat(g: GameState, spot: number, over: Partial<Customer> = {}): Customer {
  const c: Customer = {
    id: g.nextCustomerId++, spot, arrivedTick: 0, mood: 60,
    order: { recipeId: 'screwdriver', placedTick: 0 }, graceUntilTick: 480, nextDecisionTick: null,
    compUsed: false, alcoholTenthsMl: 0, drunkLevel: 'sober', drinksServed: 0, ...over,
  };
  g.customers.push(c);
  g.spots[spot] = { customerId: c.id, dirty: false };
  return c;
}

const withGlass = (g: GameState): void => {
  g.station.glassId = content.glasses[0]!.id;
};

/** Runs events in order and gathers all commands and UI actions. */
function run(g: GameState, events: InputEvent[], input: InputState = initialInput()) {
  const commands = [];
  const ui = [];
  for (const ev of events) {
    const r = handleInput(input, ev, layout, g);
    input = r.input;
    commands.push(...r.commands);
    ui.push(...r.ui);
  }
  return { input, commands, ui };
}

describe('station clicks', () => {
  it('gives place_glass on a glass slot with an empty mat', () => {
    const id = content.glasses[1]!.id;
    expect(run(game(), [down(at('glass', id))]).commands).toEqual([{ kind: 'place_glass', glassId: id }]);
  });

  it('gives nothing on a glass slot while a glass is on the mat', () => {
    expect(run(game(withGlass), [down(at('glass', content.glasses[1]!.id))]).commands).toEqual([]);
  });

  it('gives add_ice on the ice bin', () => {
    expect(run(game(withGlass), [down(at('ice'))]).commands).toEqual([{ kind: 'add_ice' }]);
  });

  it('gives do_method on each method', () => {
    for (const method of ['stir', 'shake', 'blend'] as const) {
      expect(run(game(withGlass), [down(at('method', method))]).commands).toEqual([{ kind: 'do_method', method }]);
    }
  });

  it('gives add_garnish on a garnish', () => {
    const id = content.garnishes[0]!.id;
    expect(run(game(withGlass), [down(at('garnish', id))]).commands).toEqual([{ kind: 'add_garnish', garnishId: id }]);
  });

  it('gives dump on the sink', () => {
    expect(run(game(withGlass), [down(at('sink'))]).commands).toEqual([{ kind: 'dump' }]);
  });

  it('gives nothing for a right click on the station', () => {
    expect(run(game(withGlass), [down(at('sink'), 2), up(at('sink'), 2)]).commands).toEqual([]);
  });
});

describe('the pour', () => {
  it('gives pour_start on a down on a bottle and pour_stop on an up at another place', () => {
    const g = game(withGlass);
    const id = content.ingredients[2]!.id;
    const first = handleInput(initialInput(), down(at('bottle', id)), layout, g);
    expect(first.commands).toEqual([{ kind: 'pour_start', ingredientId: id }]);
    expect(first.input.pouring).toBe(true);
    const moved = handleInput(first.input, { type: 'move', button: 0, ...mid(at('sink')) }, layout, g);
    expect(moved.commands).toEqual([]);
    const second = handleInput(moved.input, up(at('sink')), layout, g);
    expect(second.commands).toEqual([{ kind: 'pour_stop' }]);
    expect(second.input.pouring).toBe(false);
  });

  it('gives pour_stop on an up outside every region', () => {
    const r = run(game(withGlass), [down(at('bottle', content.ingredients[0]!.id)), { type: 'up', button: 0, x: 2, y: 2 }]);
    expect(r.commands.map((c) => c.kind)).toEqual(['pour_start', 'pour_stop']);
  });

  it('gives pour_stop when the core has a pour and the shell lost the down', () => {
    const g = game((s) => {
      withGlass(s);
      s.pour = { ingredientId: content.ingredients[0]!.id, startTick: 0, pouredTenthsMl: 0, spilledTenthsMl: 0 };
    });
    expect(run(g, [up(at('mat'))]).commands).toEqual([{ kind: 'pour_stop' }]);
  });

  it('gives no pour_stop on an up with no pour', () => {
    expect(run(game(withGlass), [up(at('mat'))]).commands).toEqual([]);
  });
});

describe('serve', () => {
  it('gives serve on a click on a customer while a glass is on the mat', () => {
    let c!: Customer;
    const g = game((s) => {
      withGlass(s);
      c = seat(s, 1);
    });
    expect(run(g, [down(at('customer', 1)), up(at('customer', 1))]).commands).toEqual([{ kind: 'serve', customerId: c.id, comp: false }]);
  });

  it('gives serve on a drag from the mat to a customer', () => {
    let c!: Customer;
    const g = game((s) => {
      withGlass(s);
      c = seat(s, 2);
    });
    const r = run(g, [down(at('mat')), { type: 'move', button: 0, ...mid(at('customer', 2)) }, up(at('customer', 2))]);
    expect(r.commands).toEqual([{ kind: 'serve', customerId: c.id, comp: false }]);
    expect(r.input.dragging).toBe(false);
  });

  it('gives nothing on a drag from the mat to a place with no customer', () => {
    const g = game((s) => {
      withGlass(s);
      seat(s, 0);
    });
    expect(run(g, [down(at('mat')), up(at('customer', 1))]).commands).toEqual([]);
    expect(run(g, [down(at('mat')), up(at('sink'))]).commands).toEqual([]);
  });

  it('gives nothing on a click on a customer with an empty mat', () => {
    const g = game((s) => {
      seat(s, 0);
    });
    expect(run(g, [down(at('customer', 0)), up(at('customer', 0))]).commands).toEqual([]);
  });

  it('gives nothing on a click on an empty clean spot', () => {
    expect(run(game(withGlass), [down(at('customer', 0))]).commands).toEqual([]);
  });
});

describe('clean_spot', () => {
  it('gives clean_spot on a click on an empty dirty spot', () => {
    const g = game((s) => {
      s.spots[1] = { customerId: null, dirty: true };
    });
    expect(run(g, [down(at('customer', 1))]).commands).toEqual([{ kind: 'clean_spot', spot: 1 }]);
  });
});

describe('the free drink menu', () => {
  it('opens on a right click on a customer, with one "On the house" item', () => {
    let c!: Customer;
    const g = game((s) => {
      c = seat(s, 0);
    });
    const r = run(g, [down(at('customer', 0), 2), up(at('customer', 0), 2)]);
    expect(r.commands).toEqual([]);
    expect(r.input.menu?.customerId).toBe(c.id);
    const items = menuRegions(r.input);
    expect(items).toHaveLength(1);
    expect(items[0]!.id).toBe('on-the-house');
    expect(items[0]!.w).toBeGreaterThanOrEqual(48);
    expect(items[0]!.h).toBeGreaterThanOrEqual(48);
  });

  it('opens no menu on a right click on an empty spot', () => {
    const r = run(game(), [down(at('customer', 0), 2)]);
    expect(r.input.menu).toBeNull();
    expect(menuRegions(r.input)).toEqual([]);
  });

  it('keeps the menu inside the screen', () => {
    const g = game((s) => {
      seat(s, 2);
    });
    const c = at('customer', 2);
    const r = run(g, [{ type: 'down', button: 2, x: c.x + c.w - 1, y: c.y + c.h - 1 }]);
    const item = menuRegions(r.input)[0]!;
    expect(item.x + item.w).toBeLessThanOrEqual(1280);
    expect(item.y + item.h).toBeLessThanOrEqual(720);
  });

  it('arms the free drink: the next serve to that customer has comp true, then the flag clears', () => {
    let c!: Customer;
    const g = game((s) => {
      withGlass(s);
      c = seat(s, 0);
    });
    const opened = run(g, [down(at('customer', 0), 2), up(at('customer', 0), 2)]);
    const item = menuRegions(opened.input)[0]!;
    const armed = run(g, [down(item), up(item)], opened.input);
    expect(armed.commands).toEqual([]);
    expect(armed.input.menu).toBeNull();
    expect(armed.input.compFor).toBe(c.id);

    const served = run(g, [down(at('customer', 0)), up(at('customer', 0))], armed.input);
    expect(served.commands).toEqual([{ kind: 'serve', customerId: c.id, comp: true }]);
    expect(served.input.compFor).toBeNull();

    const again = run(g, [down(at('customer', 0))], served.input);
    expect(again.commands).toEqual([{ kind: 'serve', customerId: c.id, comp: false }]);
  });

  it('keeps the flag when the player serves another customer', () => {
    let a!: Customer;
    let b!: Customer;
    const g = game((s) => {
      withGlass(s);
      a = seat(s, 0);
      b = seat(s, 1);
    });
    const opened = run(g, [down(at('customer', 0), 2)]);
    const armed = run(g, [down(menuRegions(opened.input)[0]!)], opened.input);
    const other = run(g, [down(at('customer', 1))], armed.input);
    expect(other.commands).toEqual([{ kind: 'serve', customerId: b.id, comp: false }]);
    expect(other.input.compFor).toBe(a.id);
  });

  it('gives comp false when the customer already had a free drink', () => {
    let c!: Customer;
    const g = game((s) => {
      withGlass(s);
      c = seat(s, 0, { compUsed: true });
    });
    const opened = run(g, [down(at('customer', 0), 2)]);
    const armed = run(g, [down(menuRegions(opened.input)[0]!)], opened.input);
    expect(run(g, [down(at('customer', 0))], armed.input).commands).toEqual([{ kind: 'serve', customerId: c.id, comp: false }]);
  });

  it('closes on a click outside the menu, with no command and no free drink', () => {
    const g = game((s) => {
      withGlass(s);
      seat(s, 0);
    });
    const opened = run(g, [down(at('customer', 0), 2)]);
    const closed = run(g, [down(at('sink'))], opened.input);
    expect(closed.input.menu).toBeNull();
    expect(closed.input.compFor).toBeNull();
    expect(closed.commands).toEqual([]);
  });

  it('closes on Escape', () => {
    const g = game((s) => {
      seat(s, 0);
    });
    const opened = run(g, [down(at('customer', 0), 2)]);
    const r = run(g, [key('Escape')], opened.input);
    expect(r.input.menu).toBeNull();
    expect(r.ui).toEqual(['close']);
  });
});

describe('UI actions', () => {
  it('gives toggle_book on the r key and on a click on the book', () => {
    expect(run(game(), [key('r')]).ui).toEqual(['toggle_book']);
    expect(run(game(), [down(at('book'))]).ui).toEqual(['toggle_book']);
    expect(run(game(), [down(at('book'))]).commands).toEqual([]);
  });

  it('gives close on Escape', () => {
    expect(run(game(), [key('Escape')]).ui).toEqual(['close']);
  });

  it('gives nothing on another key', () => {
    expect(run(game(), [key('x')])).toMatchObject({ commands: [], ui: [] });
  });

  it('gives toggle_units on a click on units', () => {
    expect(run(game(), [down(at('units'))]).ui).toEqual(['toggle_units']);
  });

  it('gives new_shift on the new-shift button of the summary layer only', () => {
    const button = layout.summary.find((r) => r.kind === 'new-shift')!;
    const closed = game((s) => {
      s.phase = 'closed';
    });
    expect(run(closed, [down(button)])).toMatchObject({ commands: [], ui: ['new_shift'] });
    expect(run(game(), [down(button)]).ui).toEqual([]);
  });

  it('gives no core command on the summary layer', () => {
    const closed = game((s) => {
      s.phase = 'closed';
      withGlass(s);
    });
    expect(run(closed, [down(at('sink')), down(at('ice'))])).toMatchObject({ commands: [], ui: [] });
  });
});

describe('the recipe book', () => {
  const recipes = content.recipes;
  /** Runs events with the recipes, so the open book takes its clicks. */
  function runBook(g: GameState, events: InputEvent[], input: InputState = initialInput()) {
    const commands = [];
    const ui = [];
    for (const ev of events) {
      const r = handleInput(input, ev, layout, g, recipes);
      input = r.input;
      commands.push(...r.commands);
      ui.push(...r.ui);
    }
    return { input, commands, ui };
  }
  const open = (): InputState => runBook(game(), [key('r')]).input;
  const rowOf = (input: InputState, id: string) => bookRegions(recipes, input.book!).find((r) => r.kind === 'book-recipe' && r.id === id)!;

  it('opens on the r key and on a click on the book button', () => {
    expect(open().book).toEqual({ query: '', selected: null });
    expect(runBook(game(), [down(at('book'))]).input.book).toEqual({ query: '', selected: null });
  });

  it('types letters in the search box while open, the r key too, and deletes with Backspace', () => {
    const r = runBook(game(), [key('t'), key('o'), key('r'), key('Backspace'), key('n')], open());
    expect(r.input.book?.query).toBe('ton');
    expect(r.ui).toEqual([]);
    expect(r.commands).toEqual([]);
  });

  it('closes on Escape and on its close button', () => {
    const esc = runBook(game(), [key('Escape')], open());
    expect(esc.input.book).toBeNull();
    expect(esc.ui).toEqual(['close']);
    const close = bookRegions(recipes, open().book!).find((r) => r.kind === 'book-close')!;
    const click = runBook(game(), [down(close)], open());
    expect(click.input.book).toBeNull();
    expect(click.ui).toEqual(['close']);
  });

  it('selects a recipe on a click on its row, with no core command', () => {
    const input = open();
    const r = runBook(game(withGlass), [down(rowOf(input, 'screwdriver')), up(rowOf(input, 'screwdriver'))], input);
    expect(r.input.book?.selected).toBe('screwdriver');
    expect(r.commands).toEqual([]);
  });

  it('lets clicks outside the book reach the bar', () => {
    const bottle = at('bottle', content.ingredients[0]!.id);
    expect(inBook(bottle.x + bottle.w, bottle.y + bottle.h)).toBe(false);
    const r = runBook(game(withGlass), [down(at('ice')), down(bottle)], open());
    expect(r.commands).toEqual([{ kind: 'add_ice' }, { kind: 'pour_start', ingredientId: bottle.id }]);
    expect(r.input.book).not.toBeNull();
  });

  it('gives nothing on a click on an empty part of the book', () => {
    // The book covers no bar region (playtest 2026-12-06). Its empty parts take the click.
    const x = BOOK_PANEL.x + BOOK_PANEL.w - 10;
    const y = BOOK_PANEL.y + BOOK_PANEL.h - 6;
    expect(inBook(x, y)).toBe(true);
    const r = runBook(game(), [{ type: 'down', button: 0, x, y }], open());
    expect(r.commands).toEqual([]);
    expect(r.ui).toEqual([]);
    expect(r.input.book).not.toBeNull();
  });

  it('stops a pour on an up inside the book', () => {
    const input = open();
    const r = runBook(game(withGlass), [down(at('bottle', content.ingredients[0]!.id)), up(rowOf(input, 'screwdriver'))], input);
    expect(r.commands.map((c) => c.kind)).toEqual(['pour_start', 'pour_stop']);
  });

  it('serves nobody on a drop of the glass on the book', () => {
    const g = game((s) => {
      withGlass(s);
      seat(s, 0);
    });
    const x = BOOK_PANEL.x + 20;
    const y = BOOK_PANEL.y + BOOK_PANEL.h - 6;
    expect(inBook(x, y)).toBe(true);
    const r = runBook(g, [down(at('mat')), { type: 'up', button: 0, x, y }], open());
    expect(r.commands).toEqual([]);
  });

  it('gives the menu the click before the book', () => {
    let c!: Customer;
    const g = game((s) => {
      c = seat(s, 0);
    });
    const opened = runBook(g, [down(at('customer', 0), 2)], open());
    const armed = runBook(g, [down(menuRegions(opened.input)[0]!)], opened.input);
    expect(armed.input.compFor).toBe(c.id);
    expect(armed.input.book).not.toBeNull();
  });
});

describe('purity', () => {
  it('never changes the game state', () => {
    const g = game((s) => {
      withGlass(s);
      seat(s, 0);
      s.spots[1] = { customerId: null, dirty: true };
    });
    const before = snapshot(g);
    const events: InputEvent[] = [];
    for (const r of layout.regions) events.push(down(r), up(r), down(r, 2), up(r, 2), key('Escape'));
    run(g, events);
    expect(g).toEqual(before);
  });

  it('tracks the pointer on move', () => {
    const r = handleInput(initialInput(), { type: 'move', button: 0, x: 10, y: 20 }, layout, game());
    expect(r.input.pointer).toEqual({ x: 10, y: 20 });
    expect(r.commands).toEqual([]);
  });
});
