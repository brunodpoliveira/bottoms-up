# Task queue and the overnight runner

The runner takes one task from `todo/`, builds it in a git worktree with `claude -p`, checks it again, asks a read-only critic, and merges it to `main`. It keeps no state in memory. Everything lives in this folder, in `runs/` and in git.

## Folders

| Path | Content |
|---|---|
| `todo/` | Tasks that wait. The runner takes the oldest one whose `depends` are all in `done/` and whose `owns` paths do not overlap a task in `doing/`. |
| `doing/` | Tasks that run now |
| `done/` | Merged tasks, with a runner report at the end |
| `failed/` | Failed tasks and questions, with the reason at the end. The branch `task/<id>` stays for review. |
| `PAUSE` | While this file exists, the runner starts nothing |

## Write a task

1. Copy `TASK-TEMPLATE.md` to `todo/<id>.md`. The id looks like `0012-short-slug`.
2. Give 60 to 90 minutes of work. Name the `owns` paths, the `proof` commands and a measurable acceptance.
3. Put `pnpm verify` in `proof`. The runner also runs `verify` on `main` after the merge.
4. Leave "Open questions" empty. A task with a question goes to `failed/` and is not started.
5. Commit the task file.

## Commands

| Command | What it does |
|---|---|
| `tools/runner/run-next.sh` | One tick by hand: one task, then exit |
| `tools/runner/run-next.sh status` | The tasks in each folder, and the tokens used in this window |
| `tools/runner/install-timer.sh` | Installs the systemd user timer: one tick every 5 minutes |
| `tools/runner/install-timer.sh --remove` | Removes the timer |
| `tools/runner/drain.sh [hours]` | Runs ticks with the night settings (2 slots, 3 GB RAM) until the queue is empty. Start it two times for two slots. |
| `touch queue/PAUSE` | Pauses the runner. `rm queue/PAUSE` starts it again. |
| `tools/runner/selftest.sh fake` | Tests the runner with a fake `claude` on a copy of the repo (about 2 min, no tokens) |
| `tools/runner/selftest.sh real` | Tests it with the real `claude -p`: 3 dummy tasks and 1 question |

## One task, step by step

1. Check `PAUSE`, free disk (10 GB) and free RAM (6 GB by day, 3 GB at night). There is no token cap (Bruno, round 6). `runs/runner-tokens.jsonl` records the usage.
2. Under the queue lock: recover stale tasks in `doing/`, fail broken files and tasks with questions, pick one task, move it to `doing/`.
3. Make the worktree `~/worktrees/bottoms-up/<id>` on branch `task/<id>`, then `pnpm install --offline`.
4. Start the builder: `claude -p` with `acceptEdits`, a fixed tool list, no MCP servers and a hard time limit (`timeout_min`).
5. Check the builder report (STATUS), the commits, and that every changed path is in `owns`.
6. Run each `proof` command again.
7. Start the read-only critic. It ends with `VERDICT: PASS` or `VERDICT: FAIL - <reasons>`.
8. Merge with `--no-ff` into `main`, then run `pnpm verify` on `main`. A DIRTY verify reverts the merge.
9. Move the task to `done/` or `failed/` with a report, and commit only the queue files.
10. Add one line to `runs/NIGHT-REPORT.md`. The timer log is `runs/runner.log`.

## Recovery

- A task in `doing/` whose runner is dead (killed, crash, reboot) goes back to `todo/` one time. The runner kills any process left in its worktree. The second time, the task goes to `failed/`.
- A task that runs more than 2 times its `timeout_min` is killed and handled the same way.
- The slot locks are `flock` locks. They free themselves when a process dies.

## Limits

- The timer is a systemd user timer. It runs only while Bruno is logged in, because lingering is off (`loginctl enable-linger` changes that).
- The runner merges into the `main` checkout in `~/MEGA/code/bottoms-up`. It does not merge when that checkout is on another branch or in a merge. A merge that touches a file with uncommitted changes fails, and the task goes to `failed/`.
