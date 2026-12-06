---
id: 0201-shell-layout-input
title: Shell layout, mouse input, units and text - pure modules with tests
owns:
  - src/shell/layout.ts
  - src/shell/input.ts
  - src/shell/units.ts
  - src/shell/text.ts
  - content/strings.json
  - tests/shell-layout.test.ts
  - tests/shell-input.test.ts
  - tests/shell-units.test.ts
  - tests/shell-text.test.ts
depends: []
timeout_min: 75
proof:
  - pnpm exec vitest run tests/shell-layout.test.ts tests/shell-input.test.ts tests/shell-units.test.ts tests/shell-text.test.ts
  - pnpm bu content-check
  - pnpm verify
---

## Goal

Make the pure parts of the M3 shell: where each thing is on the screen, how a mouse action becomes a core command, and how amounts, money and text show. These modules use no DOM, so Vitest tests them. Task 0202 draws and runs them in the browser.

Read first: `docs/CONTRACT.md` section 7, `docs/GDD.md` sections 4, 5 and 12, `src/shell/hook.ts`, `src/core/contracts/types.ts`.

## Steps

1. `src/shell/layout.ts`: `computeLayout(content: ContentBundle): Layout` and `hitTest(layout, x, y): Region | null`. Logical size 1280 x 720.
   - A `Region` has `kind`, an optional `id` or `index`, and `x, y, w, h`.
   - Clickable kinds: `customer` (index = spot), `glass` (glass id), `ice`, `bottle` (ingredient id), `method` (`stir`, `shake`, `blend`), `garnish` (garnish id), `mat`, `sink`, `book`, `units`, `new-shift`.
   - Panel kinds (not clickable): `contents`, `hud`.
   - Zones (GDD section 12): the customers in a top band. The mat and the contents panel in the center band. The bottles, glasses, ice, tools, garnishes and sink in the bottom band. The bar clock and the cash in a corner.
   - Make one slot for each glass, ingredient and garnish in the content, and one customer region for each of `rules.shift.spots`. Do not write content ids into the layout code.
   - `new-shift` is the button of the summary screen, in the center of the screen. `hitTest` returns it only when the caller asks for the summary layer (for example `hitTest(layout, x, y, 'summary')`).
2. `src/shell/input.ts`: a pure input state machine. `handleInput(input: InputState, ev: InputEvent, layout: Layout, game: GameState): { input: InputState; commands: Command[]; ui: UiAction[] }`.
   - `InputEvent`: pointer `down`, `up` or `move` with `button` (0 left, 2 right) and logical `x, y`, or `key` with `key`.
   - Left down on a glass slot with an empty mat: `place_glass`.
   - Left down on `ice`: `add_ice`. On a method: `do_method`. On a garnish: `add_garnish`. On `sink`: `dump`.
   - Left down on a bottle: `pour_start`. Left up anywhere while a pour is in progress: `pour_stop`.
   - Serve: a left click on a customer while a glass is on the mat gives `serve`. A drag from the mat to a customer also gives `serve`. A click on a customer with an empty mat gives nothing.
   - A left click on an empty dirty spot gives `clean_spot`.
   - Right click on a customer: open a small menu with one item, "On the house". `menuRegions(input)` gives its item regions. A click on the item arms the free drink for that customer. The next `serve` to that customer has `comp: true`, then the flag clears. A click outside the menu closes it.
   - Key `r` or a click on `book`: `UiAction` `toggle_book`. Key `Escape`: `close`. A click on `units`: `toggle_units`. A click on `new-shift` on the summary layer: `new_shift`.
3. `src/shell/units.ts`: `formatAmount(tenthsMl, units)`. ml: whole ml, for example `44 ml`. oz: 2 decimals at 29.5735 ml for 1 oz, for example `1.50 oz` for 444 tenths. `formatMoney(cents, t)` uses the `money` text, for example `$12.34`. `formatClock(minute)` gives `HH:MM`.
4. `src/shell/text.ts`: `makeText(strings, locale = 'en')` returns `t(key, vars?)`. It fills `{name}` slots. A missing key returns `[key]` and does not throw.
5. `content/strings.json`: add the keys that these modules use (for example `menu.on-the-house`, `money`). Use dotted kebab-case keys. English only.

## Acceptance

- `tests/shell-layout.test.ts`: with the real content (`loadContext` from `tools/content.ts`), every clickable region is inside 1280 x 720, is at least 48 x 48, and does not overlap another clickable region. There is one region for each glass, ingredient, garnish and spot. `hitTest` finds the center of each region. A test with one more ingredient in the bundle gives one more bottle slot.
- `tests/shell-input.test.ts`: one test for each mapping in step 2, with a `GameState` from `createGame`. The pour test checks that `pour_start` then `pour_stop` come from a down on a bottle and an up on another place.
- `tests/shell-units.test.ts`: 444 tenths shows `44 ml` and `1.50 oz`. 5000 tenths shows `500 ml` and `16.91 oz`. 0 shows `0 ml` and `0.00 oz`.
- `tests/shell-text.test.ts`: slots fill. A missing key gives `[key]`. Every literal key in a `t('...')` call in `src/shell/*.ts` is in the `en` table (read the files in the test).
- `pnpm bu content-check` is CLEAN. `pnpm verify` is CLEAN.

## Notes

- The shell must not change `GameState`. The input module reads it only.
- No DOM in these four modules. Lint and tests run them in Node.
- Do not change `src/shell/hook.ts`, `src/shell/main.ts` or `index.html`. Task 0202 owns `main.ts`.
- Bruno's rule: same kind of mechanics as the old demo, but never its layout or look. GDD section 12 gives the layout.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.

## Runner report (2026-12-06T22:19:53.760Z)

- Result: DONE
- Reason: merged, verify on main CLEAN (CLEAN runs/20261206-191931-verify-194120 (22.3 s))
- Run folder: runs/task-0201-shell-layout-input/20261206-191127
- Time: 8.4 min. Tokens: 1.79 M.
