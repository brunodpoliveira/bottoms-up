---
id: 0104-core-serve-shift
title: Core serve and shift - grade, mood, pay, tip, free drink, last call, closing
owns:
  - src/core/serve.ts
  - src/core/shift.ts
  - tests/core-serve.test.ts
  - tests/core-shift.test.ts
  - tests/golden/hashes.json
depends: [0101-core-station, 0102-core-grading, 0103-core-customers]
timeout_min: 90
proof:
  - pnpm exec vitest run tests/core-serve.test.ts tests/core-shift.test.ts
  - pnpm verify
---

## Goal

Implement `serve` in `src/core/serve.ts` and `shiftTick` and `barMinute` in `src/core/shift.ts` (GDD sections 7, 8.2 and 9). After this task, a whole shift plays in the core.

## Rules to implement

1. `serve`: reject `no_customer`, `no_order`, `no_glass`, and `comp_used` (a free drink for a customer who got one already).
2. Take the glass with `takeGlass`. Grade it with `gradeDrink` against the order recipe. Emit `drink_served` {customerId, recipeId, comp}, then `drink_graded` {customerId, scorePct, grade, penalties}. Add 1 to `stats.served` and to `stats.grades[grade]`.
3. Free drink: set `compUsed`, add 1 to `stats.comps`, `changeMood(+rules.mood.comp, 'comp')`.
4. `changeMood(deltaByGrade[grade], 'drink')`. If the customer left (mood 0), stop: no payment.
5. Payment: price is 0 for a free drink, else the recipe price. Tip = `floor(recipePrice * ratePct * (50 + mood) * speedPct * (100 + drunkBonusPct) / 100^4)`. `mood` is the mood after step 4. `speedPct`: the wait is `tick - order.placedTick`. Use `fastPct` up to `fastTicks`, `normalPct` up to `normalTicks`, else `slowPct`. `drunkBonusPct` comes from the level before this drink: `tipsyBonusPct`, `drunkBonusPct` or 0. Emit `payment` {customerId, price, tip}. Add to `stats.revenueCents`, `stats.tipsCents` and `cashCents`.
6. Then `addAlcohol(alcoholOf(glass))`. If the customer is still at the bar, add 1 to `drinksServed` and call `scheduleNextDecision`.
7. `shiftTick` (it runs before `tick` goes up): at `tick === lastCallTick` with phase `open`, set phase `last_call` and emit `last_call` {tick}. At `tick === lengthTicks - 1`, set phase `closed` and emit `shift_ended` {cashCents, revenueCents, tipsCents, served, grades, walkouts, incidents, spillCents, wasteCents, cleaningCents, comps}.
8. `barMinute(tick)`: `(barOpenMinute + floor(tick / 60) * barMinutesPerSecond) % 1440`.

## Acceptance

- `tests/core-serve.test.ts` covers each reject, each step, and these exact numbers with the test bundle: a perfect Screwdriver served 300 ticks after the order to a sober customer at mood 60 pays 800 and tips 324 cents: mood after the drink is 85, so `floor(800 * 25 * 135 * 120 * 100 / 100^4) = 324`.
- `tests/core-shift.test.ts` runs a full shift with the test bundle and no commands: `last_call` once at 17100, `shift_ended` once at 17999, phase `closed` after it, and every command after closing is rejected with `shift_closed`.
- Update the golden hashes if they change, with the reason in the commit message.
- `pnpm verify` is CLEAN.

## Notes

- Do not change `game.ts`, `station.ts`, `grading.ts`, `customers.ts` or `src/core/contracts/`. If one of them has a bug that blocks you, stop with STATUS: question and name the bug.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.

## Runner report (2026-12-06T21:30:50.759Z)

- Result: DONE
- Reason: merged, verify on main CLEAN (CLEAN runs/20261206-183034-verify-156002 (16.6 s))
- Run folder: runs/task-0104-core-serve-shift/20261206-182631
- Time: 4.3 min. Tokens: 1.35 M.
