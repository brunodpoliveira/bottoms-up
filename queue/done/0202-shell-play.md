---
id: 0202-shell-play
title: Shell game loop and greybox drawing - a shift plays in the browser, with the summary screen
owns:
  - src/shell/main.ts
  - src/shell/content.ts
  - src/shell/session.ts
  - src/shell/loop.ts
  - src/shell/render.ts
  - src/shell/colors.ts
  - content/strings.json
  - tests/shell-session.test.ts
  - tests/shell-loop.test.ts
depends: [0201-shell-layout-input]
timeout_min: 100
proof:
  - pnpm exec vitest run tests/shell-session.test.ts tests/shell-loop.test.ts
  - pnpm bu shots
  - pnpm bu perf
  - pnpm verify
---

## Goal

Replace the stub in `src/shell/main.ts` with the real shell. After this task, Bruno opens `pnpm dev` and plays a whole shift with the mouse, from the first customer to the summary screen. A new shift starts with one click.

Read first: `docs/CONTRACT.md` section 7, `docs/GDD.md` sections 3, 4, 9 and 12, `src/shell/hook.ts`, and the modules of task 0201 (`layout.ts`, `input.ts`, `units.ts`, `text.ts`).

## Steps

1. `src/shell/content.ts`: import `content/*.json` (Vite JSON imports) and run `checkContent`. Return the bundle or the problems.
2. `src/shell/session.ts` (pure, no DOM): `createSession(options, ctx)` makes the game with the seed and steps `options.skip` ticks. With `bot`, each tick uses `bartenderDriver.commands`. Without `bot`, the skip ticks have no commands. `advance(session, commands)` steps one tick and keeps the events of the last 600 ticks for drawing. A bot session ignores the mouse commands.
3. `src/shell/loop.ts` (pure): `ticksDue(accMs, dtMs)` gives the ticks for this frame at 60 Hz. It gives at most 10 ticks. It drops the time over the cap.
4. `src/shell/render.ts`: draw the greybox from the layout, the state and the recent events. Flat shapes, flat colors and text labels only (GDD section 12).
   - Customers: one box for each spot. Show the mood as a bar from 0 to 100, the order as a bubble with the recipe name, the drunk level, and "drinking" while there is no open order. A dirty spot shows a mess mark and a "clean" hint.
   - The mat: the glass outline, its height by capacity. Fill layers in the order of the contents, one flat color for each ingredient (`colors.ts`). Show ice scoops, garnishes and done methods.
   - The contents panel: each ingredient name and amount in the units setting, the live pour and drip, the total against the glass capacity, and a spill note when there is spill.
   - Bottles, glasses, ice, tools, garnishes, sink and book: labeled shapes. Highlight the bottle that pours.
   - The HUD corner: the bar clock (`barMinute`, `formatClock`), the cash, the tips and the units toggle. A "last call" banner while the phase is `last_call`.
   - A short hint for 1 s after a `command_rejected` event (for example "busy").
5. The summary screen while the phase is `closed`: cash, revenue, tips, drinks served, the count of each grade, walkouts, incidents, spill, waste, cleaning and free drinks. Take the numbers from `state.stats` and `cashCents`. A `new-shift` button and the Enter key start a new shift with a new seed.
6. `src/shell/main.ts`: the `requestAnimationFrame` loop. Map pointer events from CSS pixels to logical pixels (the canvas uses `object-fit: contain`). Stop the context menu on the canvas. Send keys to `handleInput`. Keep the units setting in `localStorage` (`bu.units`). The URL `units` option overrides it. With `pause`, stop the clock after the skip. Fill `window.__bu` as the contract says: `tick`, `phase`, `frameMs` (work time of each frame), `errors`, and `ready` after the first frame.
7. Add the new text keys to `content/strings.json`.

## Acceptance

- `tests/shell-session.test.ts`: for seeds 1 to 3, a bot session with `skip` = 6000 has the same `hashState` as `runScenario` of the `shift` scenario cut to 6000 ticks with the same seed. A session with no bot and no input has the same hash as the `idle` driver for 600 ticks.
- `tests/shell-loop.test.ts`: 16.7 ms gives 1 tick. 33.4 ms gives 2 ticks. 1000 ms gives 10 ticks and drops the rest. The remainder carries to the next frame.
- `pnpm bu shots` is CLEAN. Read each PNG and describe it in the report. `busy` shows 3 spots with orders and mood bars, a glass with fill layers, and amounts in ml. `busy-oz` shows the same amounts in oz. `last-call` shows the banner. `summary` shows the summary screen with the numbers and the new-shift button.
- `pnpm bu perf` is CLEAN. Give `frameMsP95` in the report.
- `pnpm verify` is CLEAN.

## Notes

- The shell never changes `GameState` (CLAUDE.md, rule 4). It calls `step` only.
- The recipe book overlay, the feedback popups and the right-click menu drawing come in task 0203. Here the `book` shot can show the bar with no book.
- Do not change `src/shell/hook.ts` or `index.html`. Write a lead request if they block you.
- `pnpm dev` is for Bruno. Use `pnpm bu shots --shot name 'query'` for an extra view.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.

## Runner report (2026-12-06T22:33:56.822Z)

- Result: DONE
- Reason: merged, verify on main CLEAN (CLEAN runs/20261206-193333-verify-206385 (23.2 s))
- Run folder: runs/task-0202-shell-play/20261206-191955
- Time: 14.0 min. Tokens: 7.47 M.
