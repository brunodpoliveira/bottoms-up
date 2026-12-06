---
id: 0102-core-grading
title: Core grading - score a drink against its recipe, and its alcohol
owns:
  - src/core/grading.ts
  - tests/core-grading.test.ts
depends: []
timeout_min: 90
proof:
  - pnpm exec vitest run tests/core-grading.test.ts
  - pnpm verify
---

## Goal

Implement `gradeDrink` and `alcoholOf` in `src/core/grading.ts` (GDD section 7). Both are pure functions of a `Station`, a `Recipe` and the content. The numbers are in `content/rules.json` (`grading`).

## Rules to implement

1. Main ingredients are the ingredients of kind `spirit`, `liqueur`, `beer` or `wine`.
2. Wrong order, score 0, grade `wrong`: the station has no glass (`no_glass`), a main ingredient of the recipe is missing (`missing:<id>`), or the glass has a main ingredient that is not in the recipe (`wrong_spirit:<id>`).
3. Amount score: `100 - floor(100 * sum(|poured - target|) / sum(target))` over the recipe ingredients. A missing non-main ingredient counts as 0 poured. The amount score is never below 0.
4. Penalties, subtracted from the amount score, with these codes:
   - `extra:<id>`: each non-main ingredient that is not in the recipe (`extraIngredient`).
   - `wrong_glass`: the glass is not the recipe glass (`wrongGlass`).
   - `ice`: the recipe wants ice and the glass has none, or the reverse (`ice`).
   - `method`: the recipe method is not `build` and the station methods do not include it (`method`).
   - `missing_garnish`: the recipe garnish is not on the glass (`garnish`).
5. The final score is clamped to 0..100. Grade: `perfect` at `perfectMinPct` or more, `good` at `goodMinPct` or more, `ok` at `okMinPct` or more, else `bad`.
6. `alcoholOf`: `floor(sum(tenthsMl * abvPermille) / 1000)` over the contents.

## Acceptance

- `tests/core-grading.test.ts` uses `tests/helpers/bundle.ts` and covers each rule and each penalty code.
- Exact cases: a Screwdriver with the exact amounts, 2 ice scoops, stirred, in a highball is `perfect` at 100. The same drink with no stir is `good` at 85. A Tequila Shot recipe poured as 4732 tenths of tequila in a pint scores 0 and is `bad`, not `wrong`, and `alcoholOf` gives 1892.
- `pnpm verify` is CLEAN.

## Notes

- Do not change `src/core/contracts/`. If a type is missing, stop with STATUS: question.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.

## Runner report (2026-12-06T20:57:50.304Z)

- Result: DONE
- Reason: merged, verify on main CLEAN (CLEAN runs/20261206-175739-verify-138433 (10.8 s))
- Run folder: runs/task-0102-core-grading/20261206-175504
- Time: 2.8 min. Tokens: 0.65 M.
