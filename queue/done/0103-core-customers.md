---
id: 0103-core-customers
title: Core customers - arrivals, orders, mood, alcohol, leaving, cleaning
owns:
  - src/core/customers.ts
  - tests/core-customers.test.ts
  - tests/golden/hashes.json
depends: [0105-content-first-slice]
timeout_min: 90
proof:
  - pnpm exec vitest run tests/core-customers.test.ts
  - pnpm verify
---

## Goal

Implement `src/core/customers.ts` (GDD sections 8.1, 8.3 and 9): `customersTick`, `changeMood`, `addAlcohol`, `scheduleNextDecision` and `cleanSpot`. The numbers are in `content/rules.json` (`shift`, `mood`, `reorder`, `alcohol`, `cleaning`).

## Rules to implement

1. Arrival: when `phase` is `open` and `tick >= nextArrivalTick`, take the free spot with the lowest index (no customer, not dirty). Make a customer: id `nextCustomerId` (then add 1), mood `nextInt(startMin, startMax)`, order of a menu recipe `menu[nextInt(0, menu.length - 1)]` with `placedTick: tick`, `graceUntilTick: tick + graceTicks`. Emit `customer_arrived` {customerId, spot}, then `order_placed` {customerId, recipeId}. Then set `nextArrivalTick = tick + nextInt(arrivalMinTicks, arrivalMaxTicks)`. Draw the random numbers in this order: mood, recipe, interval.
2. No free spot: `nextArrivalTick = tick + 60`. Empty menu: no arrival, `nextArrivalTick = tick + arrivalMinTicks`.
3. Waiting: a customer with an open order loses `decayPerSecond` mood on each tick where `tick > graceUntilTick` and `(tick - graceUntilTick) % 60 === 0`. Cause `waiting`.
4. Queasy: a customer at level `queasy` loses `queasyDecayPerSecond` mood on each tick where `tick % 60 === 0`. Cause `queasy`.
5. Alcohol clears by 1 tenth of a ml on each tick where `tick % clearTicksPerTenthMl === 0` (never below 0). Then update the level.
6. Level: the highest of `tipsy`, `drunk`, `queasy`, `vomit` whose threshold the alcohol reaches, else `sober`. Emit `drunk_level_changed` {customerId, from, to} on each change.
7. Vomit: emit `incident` {customerId, kind: 'vomit'}, add 1 to `stats.incidents`, mark the spot dirty, and the customer leaves with reason `sick`.
8. `changeMood`: clamp to 0..100. Emit `mood_changed` {customerId, from, to, cause} only when the value changes. At 0 the customer leaves with reason `angry` and `stats.walkouts` gets 1 more.
9. Leaving: emit `customer_left` {customerId, reason}, free the spot, remove the customer from `state.customers`.
10. `scheduleNextDecision`: clear the order, set `nextDecisionTick = tick + nextInt(drinkTicksMin, drinkTicksMax)`.
11. Decision at `tick === nextDecisionTick`: when `phase` is `open`, mood is `minMood` or more, and `chance(chancePermille)` is true, place a new order (as in rule 1, with a new grace time, `nextDecisionTick: null`). Else the customer leaves with reason `done`.
12. `cleanSpot`: reject `bad_spot` for an index out of range, `spot_clean` for a clean spot. Else set `busyUntilTick = tick + cleaning.ticks`, mark the spot clean, add `costCents` to `stats.cleaningCents`, subtract it from `cashCents`, and emit `spot_cleaned` {spot}.

## Acceptance

- `tests/core-customers.test.ts` uses `tests/helpers/bundle.ts` and covers each rule. It proves that the same seed gives the same arrivals, and that 3 spots take at most 3 customers.
- The idle scenario now has customers who arrive and leave angry. Update the golden hashes with `pnpm bu hashes --write`. The commit message gives the reason.
- `pnpm verify` is CLEAN.

## Notes

- Use `nextInt` and `chance` from `src/core/rng.ts` on `state.rng`. Use `emit` and `reject` from `src/core/emit.ts`.
- Do not change `game.ts` or `src/core/contracts/`. If a type is missing, stop with STATUS: question.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.

## Runner report (2026-12-06T21:26:29.996Z)

- Result: DONE
- Reason: merged, verify on main CLEAN (CLEAN runs/20261206-182610-verify-153151 (18.9 s))
- Run folder: runs/task-0103-core-customers/20261206-182138
- Time: 4.8 min. Tokens: 1.21 M.
