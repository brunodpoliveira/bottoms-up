---
id: 0101-core-station
title: Core station - glass, ice, pour, drip, spill, methods, garnish, dump
owns:
  - src/core/station.ts
  - tests/core-station.test.ts
depends: []
timeout_min: 90
proof:
  - pnpm exec vitest run tests/core-station.test.ts
  - pnpm verify
---

## Goal

Implement the glass on the mat (GDD sections 5 and 6): `stationCommand`, `stationTick` and `takeGlass` in `src/core/station.ts`. This is the pour, the core skill of the game. Read the types in `src/core/contracts/types.ts` and the numbers in `content/rules.json` (`pour`, `ice`).

## Rules to implement

1. `place_glass`: reject `unknown_glass` for an id that is not in the content. Reject `glass_on_mat` when a glass is on the mat. Else set the glass and emit `glass_placed` {glassId}.
2. `add_ice`: reject `no_glass`, `ice_full` (at `rules.ice.maxScoops`), and `no_space` (ice plus liquid would be over the capacity). Else add one scoop and emit `ice_added` {scoops} (the new total).
3. `pour_start`: reject `no_glass`, `unknown_ingredient`, `already_pouring`. Else set `state.pour` {ingredientId, startTick: tick, pouredTenthsMl: 0, spilledTenthsMl: 0} and emit `pour_started` {ingredientId}. A drip in progress ends at once: its remaining amount goes into the glass.
4. Pour flow in `stationTick`: let `e = tick - startTick - rules.pour.startDelayTicks`. While `e <= 0`, nothing flows. Else the total of this pour is `floor(e * flowTenthsMlPerSec / 60)`. Each tick adds the difference to the glass. Use integers only.
5. `pour_stop`: reject `not_pouring`. Else emit `pour_stopped` {ingredientId, amountTenthsMl} (the pour total), clear `state.pour`, and start `state.drip`. The drip adds `floor(k * dripTenthsMl / dripTicks)` in total after `k` station ticks, for k = 1 to `dripTicks`, then ends. The station tick of the stop tick is k = 1. A command applies before the station tick of the same tick, so the stop tick has no flow.
6. Contents: add to the entry of the same ingredient, or append a new entry. Keep the order of the first pour.
7. Spill: the free space is `capacity - iceScoops * scoopTenthsMl - sum(contents)`. Liquid over the free space spills. Emit one `spill` {ingredientId, amountTenthsMl} for each tick with a spill. The pour and the drip each keep `spilledTenthsMl`, the total spill of that pour or drip. When it grows from `a` to `b`, the cost is `floor(b * priceCentsPerLitre / 10000) - floor(a * priceCentsPerLitre / 10000)` cents. So one pour costs its total spill, rounded down one time. Add the cost to `stats.spillCents` and subtract it from `cashCents`.
8. `do_method`: reject `no_glass` and `empty_glass`. Else append the method and emit `method_done` {method}.
9. `add_garnish`: reject `no_glass`, `unknown_garnish`, `garnish_on_glass`. Else append and emit `garnish_added` {garnishId}.
10. `dump`: reject `no_glass`. Else the cost of the contents (same formula as a spill) goes to `stats.wasteCents` and out of `cashCents`. Emit `glass_dumped` {contents}. Clear the station, the pour and the drip.
11. `takeGlass`: return a copy of the station, clear the mat, the pour and the drip.

## Acceptance

- `tests/core-station.test.ts` covers each rule above, each reject reason, and these exact numbers with the test bundle (`tests/helpers/bundle.ts`): vodka (200 tenths/s) with `pour_start` at tick 0 and `pour_stop` at tick 141 pours 436 tenths (the last flow tick is 140: `floor(131 * 200 / 60)`). The drip after it adds 15 tenths over ticks 141 to 152. A 600-tenth shot glass that gets 700 tenths of tequila spills 100 tenths and costs 25 cents.
- No float ever enters the state (`hashState` must not throw after any test).
- `pnpm verify` is CLEAN. The golden hashes do not change (the idle scenario sends no commands).

## Notes

- Use `reject` and `emit` from `src/core/emit.ts`. The `step` function in `game.ts` already sends station commands here and calls `stationTick` each tick. Do not change `game.ts`.
- `src/core/contracts/` is lead-only. If a type is missing, stop with STATUS: question.
- Lead fix, 2026-12-06: the first run asked how to round the spill cost. `PourState` and `DripState` now have `spilledTenthsMl`, and rule 7 rounds down on the total of each pour or drip.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.

## Runner report (2026-12-06T21:23:41.005Z)

- Result: DONE
- Reason: merged, verify on main CLEAN (CLEAN runs/20261206-182325-verify-150383 (15.1 s))
- Run folder: runs/task-0101-core-station/20261206-181854
- Time: 4.8 min. Tokens: 1.04 M.
