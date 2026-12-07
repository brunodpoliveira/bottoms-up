# Contract — Bottoms Up

The lead owns this file. Agents read it before every task and ask for changes in their reports. M0 created these paths on 2026-12-06.

## 1. Modules and ownership

| Module | Paths | Owner | Notes |
|---|---|---|---|
| core: rules | `src/core/` | bottoms-up-game | Pour, grading, customers, mood, alcohol, shift. No DOM, no clock, no `Math.random`. |
| core: contracts | `src/core/contracts/` | lead only | State types, event names, command types |
| content: data | `content/*.json` | bottoms-up-content | Recipes, ingredients, glasses, customers, combos |
| content: schema and check | `src/content/` | lead only | Zod schemas (`schema.ts`) and the content check rules (`check.ts`) |
| shell | `src/shell/` | bottoms-up-game | Canvas 2D renderer, mouse input, UI, settings (oz or ml) |
| drivers | `src/drivers/` | bottoms-up-game | The scenario table, the sim loop, the drivers. M0 has the `idle` scenario. |
| tools | `tools/` | lead only | `verify`, `bu` CLI, gates, run folders, runner (M1), locks |
| tests | `tests/` | the task that owns the module | `tests/golden/hashes.json` changes only with a reason in the commit message |
| design docs | `docs/GDD.md`, `docs/RULINGS.md` | bottoms-up-designer | |
| project docs | `docs/PROJECT.md`, `docs/CONTRACT.md`, `docs/ROADMAP.md`, `CLAUDE.md`, `.claude/agents/` | lead only | |

## 2. Import directions

```
shell   -> core, content, drivers (the bot mode, M3)
drivers -> core, content, the pure shell modules (M4)
tools   -> everything
core    -> content (types only)
content -> nothing
```

Lint enforces these directions (M0).

The pure shell modules are `layout.ts`, `input.ts`, `book.ts`, `units.ts`, `text.ts` and `hook.ts` in `src/shell/`. They use no DOM and no clock (lint). The real-input driver (M4) plays through `layout.ts` and `input.ts`, as a player does.

## 3. Events

| Event | Detail | Emitted by |
|---|---|---|
| `run_started` | scenario, seed | core |
| `driver_assist` | on / off, reason | drivers |
| `run_finished` | result summary | core |
| `customer_arrived` | customerId, spot | core |
| `order_placed` | customerId, recipeId | core |
| `glass_placed` | glassId | core |
| `ice_added` | scoops | core |
| `pour_started` | ingredientId | core |
| `pour_stopped` | ingredientId, amountTenthsMl | core |
| `spill` | ingredientId, amountTenthsMl | core |
| `method_done` | method | core |
| `garnish_added` | garnishId | core |
| `drink_served` | customerId, recipeId, comp | core |
| `drink_graded` | customerId, scorePct, grade, penalties[] | core |
| `drink_refused` | customerId, recipeId, grade, wasteCents (Bruno, round 8) | core |
| `mood_changed` | customerId, from, to, cause | core |
| `payment` | customerId, price, tip | core |
| `drunk_level_changed` | customerId, from, to | core |
| `incident` | customerId, kind (vomit, pass_out) | core |
| `customer_left` | customerId, reason (done, angry, sick) | core |
| `glass_dumped` | contents | core |
| `last_call` | tick | core |
| `spot_cleaned` | spot | core |
| `command_rejected` | kind, reason | core |
| `shift_ended` | cash, tips, grades, incidents | core |

Add an event here before code emits it.

## 4. Budgets

| Budget | Limit | Checked by |
|---|---|---|
| Core step, 99th percentile, warm-up of 60 ticks left out | 0.5 ms | `pnpm bu run` (`stepMsP99`). A timing failure runs again, up to 3 runs in total. It counts only if all 3 fail. Not judged while the 1-minute load is above the core count (`timingJudged: false` in the summary). |
| Shell frame time, 95th percentile | 16.7 ms | `pnpm bu perf` |
| `verify` | 2 min | `pnpm verify` prints its time. Not judged while the 1-minute load is above the core count (`budgetJudged: false`). |
| `verify --changed` | 30 s | `pnpm verify --changed` prints its time |

## 5. Machine budget

| Item | Day | Night (23:00-07:00) |
|---|---|---|
| Runner slots | 1 | 2 |
| Browser lock (`shots`, `perf`) | 1 | 1 |
| Free RAM gate, to start a runner task (M1) | 6 GB | 3 GB |
| Free RAM gate, for `verify` and `bu run` | 2 GB | 2 GB |
| Free disk gate | 10 GB | 10 GB |
| Token cap | none (Bruno, round 6) | none |
| Out-of-memory order | tool runs set `oom_score_adj` to 1000 | same |

Computed on 2026-12-06: 4 cores, 15 GB RAM, 33 GB free disk.

## 6. Units, ids and naming

- Amounts: integer tenths of a millilitre (`amountTenthsMl`). The shell converts for display. 1 oz = 29.5735 ml.
- Time: integer ticks at 60 Hz. The bar clock is derived from ticks.
- Money: integer cents.
- Mood: integer 0 to 100.
- Ids: kebab-case strings (`screwdriver`, `highball`, `orange-juice`).
- Content files: one JSON file for each kind in `content/` (`recipes.json`, `ingredients.json`, `glasses.json`, `rules.json`, `strings.json`, later `customers.json`, `combos.json`).
- Text keys in `strings.json`: dotted kebab-case (`hud.cash`, `book.search`). Every locale has the keys of `en`.

## 7. Shell (M3)

The lead wrote this section on 2026-12-06.

### Files

| Path | Owner | Notes |
|---|---|---|
| `index.html` | lead only | One `#bar` canvas, 1280 x 720 logical pixels |
| `src/shell/hook.ts` | lead only | URL options and the test hook |
| `src/shell/main.ts` | M3 tasks | The browser entry. The M3 contract has a stub. |
| `src/shell/*.ts` (other) | M3 tasks | Layout, input, units, text, loop, render |
| `content/strings.json` | M3 tasks, then bottoms-up-content | All player text (GDD section 12) |
| `tools/browser.ts` | lead only | `bu shots`, `bu perf` |

### Rules

- The shell loads `content/*.json` with Vite JSON imports and runs `checkContent`. A DIRTY check shows the problems on the canvas and in `window.__bu.errors`.
- The shell steps the core at a fixed 60 Hz from `requestAnimationFrame`. It catches up at most 10 ticks in one frame.
- Commands from the mouse apply at the next tick. The shell never changes `GameState`. It calls `step` only.
- The shell draws from the state and from the events of the last steps. Feedback (grades, payment, spill) starts from events only.
- Draw in logical pixels (1280 x 720). Map pointer positions from CSS pixels to logical pixels.
- All player text comes from `strings.json` through one lookup function. Recipe, glass, ingredient and garnish names come from their content files.
- The oz or ml setting is kept in `localStorage` under `bu.units`. The URL option `units` overrides it.

### URL options

| Option | Effect |
|---|---|
| `seed=N` | The shift seed. Default: a seed from the clock. |
| `bot=1` | The bartender driver plays. The mouse does nothing in the bar. |
| `skip=N` | Step N ticks at once before the first frame. |
| `pause=1` | Stop the clock after the skip. `window.__bu.tick` must equal the skip. |
| `book=1` | The recipe book is open at the start. |
| `units=oz` or `units=ml` | Override the units setting. |

### Test hook

`window.__bu` (type `ShellHook` in `src/shell/hook.ts`). The shell writes it. Tools only read it. `ready` becomes true after the first frame with the URL options applied. `frameMs` holds the work time of each frame (input, steps and drawing).

### Tools

- `pnpm bu shots` takes the standard shots (`start`, `book`, `early`, `early-serve`, `busy`, `busy-serve`, `busy-oz`, `last-call`, `summary`) into `runs/<stamp>-shots-<pid>/`. `--shot name 'query'` adds a shot. A shot fails on a page error, a console error, a shell error, or a wrong tick.
- `pnpm bu perf` lets the bot play for 20 s in real time (`seed=1&bot=1&skip=3000`). The frame time p95 must be at most 16.7 ms. It is not judged while the 1-minute load is above the core count.
- Both take the machine-wide browser lock (`~/.cache/bottoms-up/locks/browser.lockdir`) and wait up to 10 minutes for it.
