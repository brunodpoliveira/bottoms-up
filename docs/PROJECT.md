# Bottoms Up

The intake answers. Every later document reads its values from here. The source of each answer is in `docs/RULINGS.md`.

## Product
- Purpose: an original bartending game in the browser. The player reads an order and picks a glass. The player pours by holding the mouse button, then mixes and serves. Customers react to speed and accuracy.
- Origin: inspired by a demo that Bruno played as a child. Same genre and kind of mechanics. No copied name, art, characters, UI layout or look.
- Users: Bruno first. Later, players on the web.
- First slice: one 5-minute shift with 5 recipes. Customers order, the player makes the drinks, gets tips and sees a cash total at the end.
- Fixed parts (Bruno's rulings):
  - Hold to pour.
  - Units oz or ml, as a setting.
  - Drink quality changes the mood meter.
  - A free drink recovers mood.
  - Dangerous combos make a customer queasy, sick or pass out.
  - ID checks.
  - Drunkenness and cut off.
  - Regulars with conversation.
  - Nights with cash goals first. Then endless and career.
- Free parts: the agents propose numbers, layout and content. Bruno approves them through the GDD (`docs/GDD.md`).

## Platform
- Runs on: desktop browser (Chrome and Firefox). Mouse first.
- Stack: TypeScript core with a fixed 60 Hz tick, Canvas 2D shell, Vite, Vitest, pnpm (the browser game row of the blueprint stack table, chosen by Bruno).
- Art: greybox (plain shapes and labels) until the first slice plays well. Then Bruno picks a direction.
- External services: none for the first slice. No login, no server, no paid API.
- Offline: yes. The built game is static files.
- CLI name: `bu` (`pnpm bu run <scenario> --seed N`).

## Machine
- CPU / RAM / GPU / disk: 4 cores, 15 GB RAM, GeForce GTX 1050, 33 GB free of 457 GB (93% used) (detected 2026-12-06).
- Node 22.22.1 is installed. pnpm 10.34.9 is in `~/.local/bin` (installed with npm on 2026-12-06, because corepack 0.24 cannot load pnpm 12).
- RAM kept free for Bruno: 6 GB (decided by agent: Bruno runs Unity, Blender and RFab jobs on the same PC).
- Agent hours: day 1 runner slot, night 2 runner slots. Night is 23:00-07:00 (hours decided by agent).
- Crash history / UPS: the PC has a UPS and is stable (Bruno, round 4). The runner uses the standard resume after a reboot.
- Disk warning: the free disk gate is 10 GB. Only 23 GB is above the gate now. Keep worktrees code-only.

## Quality
- Done for the first slice: a structural driver and a real-input driver both finish a 5-minute shift on 20 seeds with no stuck state. Each of the 5 recipes is served with a Perfect grade at least once in the sweep. The shift summary shows cash, tips and the grade count. Screenshots show the bar, an order, a pour in progress and the shift summary.
- Budgets: 60 fps in the shell on this PC (frame time under 16.7 ms at the 95th percentile). One core step under 0.5 ms. `verify` under 2 minutes (decided by agent).
- Must never break: pour amounts are deterministic for the same inputs and seed. The oz and ml displays show the same stored amount. A grade never goes above 100% or below 0%.

## Process
- Branch rule: commit to main directly (Bruno, round 3). Interactive sessions commit when the task works, by Bruno's global rule. Runner tasks work in a worktree and the runner merges to main only when `verify` is CLEAN and the critic passes.
- Push / PR / deploy: the remote is the private repo `brunodpoliveira/bottoms-up`. Push only when Bruno says so. No pull requests and no deploy unless Bruno asks.
- Nightly limit: 20 M tokens a night (Bruno, round 4). The runner adds the token usage from the `claude -p` JSON output. It starts no new task above the cap.
- Report channel: `runs/NIGHT-REPORT.md` for the runner, and the agent's final report in chat (decided by agent).
- Runner token cap by day: the same 20 M tokens as at night (decided by agent, because Bruno set only the night cap).
- Runner worktrees: `~/worktrees/bottoms-up/`, outside MEGA, so MEGA does not sync them (decided by agent).
- Writing style: ASD-STE100 Simplified Technical English, STE-flavored mode. Check prose with `python3 ~/.claude/skills/ste-writing/ste-lint.py --fail-over 2.5 FILE`.

## Agents
| Agent | Job | Writes |
|---|---|---|
| `bottoms-up-game` | Builds and tests the game: harness, core, shell, drivers | `src/`, `tests/`, `tools/` (lead tasks only) |
| `bottoms-up-designer` | Keeps the GDD and the rulings. Asks Bruno questions. Writes no code. | `docs/GDD.md`, `docs/RULINGS.md` |
| `bottoms-up-content` | Writes recipes, ingredients, glasses and customers as data. Runs `content check`. | `content/` (not the schema) |
| Overnight runner | Starts one `claude -p` builder for each task in `queue/`, then a critic. Built in milestone M1. | `queue/`, `runs/` |

## Milestones
| Id | Milestone | Status |
|---|---|---|
| M0 | Harness: pnpm, typecheck, lint with import rules, Vitest, `verify`, `bu run`, `bu triage`, run folders, seeded RNG, empty core | done 2026-12-06 |
| M1 | Overnight runner and queue | done 2026-12-06. Bruno had the timer installed on 2026-12-06. |
| M2 | Core of the first slice: pour, glasses, recipes, grading, customers, mood, tips, shift | done 2026-12-06. Tasks 0101-0106 merged. The bot plays seeds 1-10: 21-23 drinks each, all perfect. |
| M3 | Shell of the first slice: greybox bar on Canvas, mouse input, `bu shots`, `bu perf` | done 2026-12-06. Tasks 0201-0203 merged. The lead played one shift by hand in the browser. |
| M4 | Real-input driver, seed sweep and tuning (first slice done) | contract done 2026-12-06. Task 0301 in the queue. Tuning waits for Bruno's playtest notes. |

## Decided by agent
- 6 GB RAM kept free for Bruno: he runs heavy tools on the same PC.
- Night hours 23:00-07:00: a common default. Bruno can change them.
- Budgets (60 fps, 0.5 ms step, 2 min verify): the blueprint defaults for a browser game.
- Report channel: the blueprint default.
- The core stores amounts in integer tenths of a millilitre. The oz display converts at 29.5735 ml for 1 oz. Integers keep the core deterministic.
