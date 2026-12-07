---
id: 0301-driver-human
title: Real-input driver - a simulated player plays a shift through the screen's mouse mapping, at 3 skill levels
owns:
  - src/drivers/human.ts
  - src/drivers/scenarios.ts
  - src/drivers/index.ts
  - tests/drivers-human.test.ts
  - tests/drivers-shift.test.ts
  - tests/golden/hashes.json
depends: []
timeout_min: 90
proof:
  - pnpm exec vitest run tests/drivers-human.test.ts
  - pnpm bu run shift-expert --seeds 1..20
  - pnpm bu run shift-human --seeds 1..20
  - pnpm bu run shift-novice --seeds 1..20
  - pnpm verify
---

## Goal

Make the real-input driver of M4. It plays like a person: it looks at the bar, moves the mouse to a place on the screen, clicks or holds, and makes mistakes of timing. All its commands come from the shell input module, so a sweep tests the mouse mapping too. Three skill levels give the numbers for tuning before Bruno's playtest notes come in.

Read first: `docs/CONTRACT.md` sections 2 and 7, `docs/GDD.md` sections 4, 5 and 7, `docs/PROJECT.md` (Quality), `src/drivers/driver.ts`, `src/drivers/scenarios.ts` (`makeDriver`, `goldenSeeds`), `src/drivers/bartender.ts`, `src/shell/layout.ts`, `src/shell/input.ts`.

## Steps

1. `src/drivers/human.ts`: `makeHumanDriver(profile: HumanProfile, seed: number): Driver` with `structural: false`. It keeps its own memory: an `InputState` from `initialInput()`, its plan and its timers.
2. Each tick the driver gives `InputEvent`s at logical positions (the center of a region from `computeLayout`, plus a seeded jitter inside the region). It sends them through `handleInput`, and returns the commands that `handleInput` gives. It never builds a `Command` itself.
3. Randomness: its own generator from `src/core/rng.ts`, seeded from the run seed (for example `createRng(seed ^ 0x5eed)`). The same seed gives the same run.
4. The plan of one drink, like the bot: glass, ice, each pour, method, garnish, serve (click the customer). Pick the order with the lowest mood first. Clean a dirty spot when the mat is empty.
5. The pour: a left down on the bottle, then a left up at the tick where the expected amount (target minus the drip) is reached, plus a seeded release error.
6. `HumanProfile` (constants in `human.ts`, not game content):

| Profile | Delay between actions (ticks) | Release error (ticks) | Forget the method or garnish (‰) | Recipe book |
|---|---|---|---|---|
| `expert` | 12 to 20 | -3 to +3 | 0 | never |
| `average` | 20 to 40 | -8 to +8 | 20 | never |
| `novice` | 35 to 70 | -15 to +15 | 60 | opens the book for 180 ticks before the first drink of each recipe |

   The book: send the `r` key, wait, then `Escape`. The clock runs (Bruno, round 4).
7. Add 3 scenarios to `src/drivers/scenarios.ts`: `shift-expert`, `shift-human` (the `average` profile) and `shift-novice`. Each one has `ticks` of a whole shift (18000), `makeDriver`, and `goldenSeeds: [1]`. Then run `pnpm bu hashes --write`. Give the reason in the commit message.

## Acceptance

- The 3 sweeps of seeds 1 to 20 are CLEAN. Each seed has one `shift_ended`, 0 `driver_assist`, and the shift ends on the summary (phase `closed`).
- `tests/drivers-human.test.ts`:
  - the same seed gives the same hash two times
  - a replay of the recorded inputs gives the same hash
  - the driver returns only commands that come from `handleInput` (wrap `handleInput` with a counter in the test, or compare the commands with the results of `handleInput`)
  - expert serves more drinks than novice, on the mean of seeds 1 to 5
  - over seeds 1 to 20 of `shift-expert`, each of the 5 recipes gets at least one `perfect`
- The report gives a table from the `quality` field of the 3 sweep summaries (min, mean and max): served, perfect, good, ok, bad, wrong, walkouts, rejects and cash. Name the run folders.
- If a profile shows a stuck state, a reject loop or 0 drinks served, find the cause with the event log. Report it. Do not change the core or the content to hide it.
- `pnpm verify` is CLEAN and stays under 2 minutes.

## Notes

- Do not change `src/core/`, `src/shell/` or `content/`. If the shell input blocks the driver, stop with STATUS: question and name the problem.
- `tests/drivers-shift.test.ts` is yours only if a new scenario breaks it.
- The quality numbers are for tuning. The task does not need a target value for them.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.

## Runner report (2026-12-07T01:01:39.625Z)

- Result: FAILED
- Reason: proof failed: "pnpm verify" (exit 1), see proof-5.log
- Run folder: runs/task-0301-driver-human/20261206-213517
- Time: 26.3 min. Tokens: 5.70 M.
- The branch task/0301-driver-human stays for review.

## Lead note (2026-12-06)

- The proof verify failed only on its time: 142.4 s at a load of 12.4 on 4 cores. All steps passed. The builder's verify took 74.6 s.
- Fix: 9094fa8 (the verify time limit is not judged above 1 load for each core).
- The critic did not run. The lead read the diff in its place: all commands come from `handleInput`, and the driver uses the seeded generator.
- The lead merged the branch in 8c2e569.
- Proof: runs/20261206-220243-verify-304328 (CLEAN), runs/20261206-220355-sweep-304972, runs/20261206-220427-sweep-305122, runs/20261206-220457-sweep-305280 (all CLEAN).
