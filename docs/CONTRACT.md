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
| project docs | `docs/PROJECT.md`, `docs/CONTRACT.md`, `CLAUDE.md`, `.claude/agents/` | lead only | |

## 2. Import directions

```
shell   -> core, content
drivers -> core, content
tools   -> everything
core    -> content (types only)
content -> nothing
```

Lint enforces these directions (M0).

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
| `verify` | 2 min | `pnpm verify` prints its time |
| `verify --changed` | 30 s | `pnpm verify --changed` prints its time |

## 5. Machine budget

| Item | Day | Night (23:00-07:00) |
|---|---|---|
| Runner slots | 1 | 2 |
| Browser lock (`shots`, `perf`) | 1 | 1 |
| Free RAM gate, to start a runner task (M1) | 6 GB | 3 GB |
| Free RAM gate, for `verify` and `bu run` | 2 GB | 2 GB |
| Free disk gate | 10 GB | 10 GB |
| Token cap for each window (07:00-23:00, 23:00-07:00) | 20 M | 20 M |
| Out-of-memory order | tool runs set `oom_score_adj` to 1000 | same |

Computed on 2026-12-06: 4 cores, 15 GB RAM, 33 GB free disk.

## 6. Units, ids and naming

- Amounts: integer tenths of a millilitre (`amountTenthsMl`). The shell converts for display. 1 oz = 29.5735 ml.
- Time: integer ticks at 60 Hz. The bar clock is derived from ticks.
- Money: integer cents.
- Mood: integer 0 to 100.
- Ids: kebab-case strings (`screwdriver`, `highball`, `orange-juice`).
- Content files: one JSON file for each kind in `content/` (`recipes.json`, `ingredients.json`, `glasses.json`, `customers.json`, `combos.json`).
