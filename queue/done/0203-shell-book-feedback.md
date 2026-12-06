---
id: 0203-shell-book-feedback
title: Shell recipe book, feedback popups and the free-drink menu
owns:
  - src/shell/book.ts
  - src/shell/feedback.ts
  - src/shell/render.ts
  - src/shell/main.ts
  - src/shell/input.ts
  - content/strings.json
  - tests/shell-book.test.ts
  - tests/shell-feedback.test.ts
  - tests/shell-input.test.ts
depends: [0202-shell-play]
timeout_min: 100
proof:
  - pnpm exec vitest run tests/shell-book.test.ts tests/shell-feedback.test.ts tests/shell-input.test.ts
  - pnpm bu shots
  - pnpm bu perf
  - pnpm verify
---

## Goal

Add the last parts that a player needs for a first manual play: the recipe book, the feedback after each action, and the "On the house" menu. After this task, the first slice of M3 is complete.

Read first: `docs/CONTRACT.md` section 7, `docs/GDD.md` sections 4, 7, 8 and 12, and the shell modules of tasks 0201 and 0202.

## Steps

1. `src/shell/book.ts` (pure): `filterRecipes(recipes, query)` gives the recipes whose name contains the query, A to Z, case-insensitive. `recipeLines(recipe, content, units, t)` gives the lines of one recipe: glass, ice scoops, each ingredient with its amount in the units setting, method and garnish.
2. The book overlay: it opens with the `book` region, the `r` key or the URL option `book=1`. It shows an A-Z list of all recipes and a search box. Letter keys type in the search box, Backspace deletes, Escape closes the book. A click on a recipe shows its lines.
   - The clock runs while the book is open (Bruno, round 4).
   - The book covers at most the right 40 % of the screen. Clicks outside the book still reach the bar. While the book is open, the `r` key types in the search box. Escape closes the book.
3. `src/shell/feedback.ts` (pure): `popupsFrom(events, tick)` gives short popups with a position key and an end tick (1.5 s), from these events only:
   - `drink_graded`: the grade word and the score, above the customer.
   - `payment`: the price and the tip.
   - `mood_changed`: an up or down mark at the mood bar.
   - `spill`: "spill" at the mat.
   - `incident` (vomit): a short comic line at the spot.
   - `customer_left` (angry): "walked out".
   - `last_call`: a banner for 3 s.
   - `command_rejected`: the reason as a hint at the mouse position or the mat.
4. Draw the right-click menu of task 0201 (`menuRegions`) and an "On the house" tag on a customer whose free drink is armed.
5. Hover: highlight the clickable region under the mouse.
6. Add the new text keys to `content/strings.json`. Keep the 16+ comedy tone, with mild words only (GDD section 12).

## Acceptance

- `tests/shell-book.test.ts`: `filterRecipes` with `''` gives the 5 recipes A to Z. `'ton'` gives Gin and Tonic only. `recipeLines` for the Screwdriver shows `44 ml` vodka in ml and `1.50 oz` vodka in oz.
- `tests/shell-feedback.test.ts`: one test for each event in step 3. A popup ends 90 ticks after its event (180 for `last_call`).
- `tests/shell-input.test.ts` still passes, with any new cases for the book clicks.
- `pnpm bu shots` is CLEAN. Add `--shot` views if you need them. Read each PNG and describe it in the report. `book` shows the A-Z list of the 5 recipes. `early` and `busy` show popups when an event is recent.
- `pnpm bu perf` is CLEAN. Give `frameMsP95` in the report.
- `pnpm verify` is CLEAN.

## Notes

- Feedback starts from core events only (CLAUDE.md, rule 4).
- No sound in the first slice.
- Do not change `src/shell/hook.ts` or `index.html`.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.

## Runner report (2026-12-06T23:38:27.103Z)

- Result: DONE
- Reason: merged, verify on main CLEAN (CLEAN runs/20261206-203757-verify-242331 (29.1 s))
- Run folder: runs/task-0203-shell-book-feedback/20261206-193358
- Time: 64.5 min. Tokens: 13.59 M.
