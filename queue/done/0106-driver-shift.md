---
id: 0106-driver-shift
title: Structural driver and the shift scenario - a bot bartender plays a whole shift
owns:
  - src/drivers/**
  - tests/drivers-shift.test.ts
  - tests/golden/hashes.json
depends: [0104-core-serve-shift, 0105-content-first-slice]
timeout_min: 90
proof:
  - pnpm exec vitest run tests/drivers-shift.test.ts
  - pnpm bu run shift --seeds 1..10
  - pnpm verify
---

## Goal

Write the structural driver (HARNESS.md section 3) and a `shift` scenario. The driver plays a whole 5-minute shift like a bartender: it proves that the core of the first slice works end to end (milestone M2).

## Rules to implement

1. Add `src/drivers/bartender.ts`: a `Driver` with `structural: true`. Each tick it reads the state and gives the next commands for the customer with the oldest open order: place the recipe glass, add the recipe ice, pour each ingredient, stop the pour at the target minus the drip (`rules.pour.dripTenthsMl`), do the method, add the garnish, serve.
2. It sends only commands that a player can send. When it cheats in any way (for example, it skips a step or forces a state), it adds a `driver_assist` event with the reason. The goal is no cheat at all.
3. It sends no command that the core rejects. Use the state to avoid rejects (wait for the drip to end, do not serve a customer who left).
4. When a customer leaves while the driver makes their drink, the driver dumps the glass or serves the next customer who ordered the same recipe.
5. Add the `shift` scenario to `src/drivers/scenarios.ts` with `ticks` = `rules.shift.lengthTicks` of the real content (18000).

## Acceptance

- `pnpm bu run shift --seeds 1..10` is CLEAN.
- `tests/drivers-shift.test.ts` runs seeds 1 to 10 with the real content (`loadContext` from `tools/content.ts`) and checks: `shift_ended` once for each seed, 0 `command_rejected`, 0 `driver_assist`, at least 15 drinks served for each seed, and each of the 5 recipes graded `perfect` at least once over the 10 seeds.
- The report gives, for seeds 1 to 10: served, perfect count, walkouts, incidents and cash, from the events.
- Add `shift` to the golden hashes with `pnpm bu hashes --write`. The commit message gives the reason.
- `pnpm verify` is CLEAN and stays under its 2-minute budget.

## Notes

- Drivers never read files. `tools/` loads the content and passes it in `ctx`.
- Do not change `src/core/`. If the core blocks the driver, stop with STATUS: question and name the problem.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.

## Runner report (2026-12-06T21:36:49.801Z)

- Result: FAILED
- Reason: verify on main was DIRTY after the merge. The merge is reverted.
- Run folder: runs/task-0106-driver-shift/20261206-183052
- Time: 6.0 min. Tokens: 1.80 M.
- The branch task/0106-driver-shift stays for review.

## Lead note (2026-12-06)

- The failure came from the harness, not from this task. Verify on main failed only on the idle step time (p99 0.512 ms at a load of 6.5).
- Fix: 4860105 (best of 3 runs) and 7836cd3 (no timing check above 1 load for each core, a 30 s test cap).
- The lead restored the merge in 652f6f4.
- Proof: runs/20261206-184106-sweep-163182 (shift, seeds 1-10, CLEAN) and runs/20261206-184617-verify-165694 (CLEAN).
