# CLAUDE.md — Bottoms Up

An original bartending game in the browser. TypeScript core, Canvas 2D shell. These rules bind every agent in this repo. `docs/PROJECT.md` holds Bruno's answers. `docs/CONTRACT.md` holds the ownership table, the events and the budgets. `docs/GDD.md` holds the design.

## Originality

Bottoms Up is inspired by a bartending demo that Bruno played as a child. Use the same kind of mechanics. Never copy the name, art, characters, UI layout, text or look of that game, or of any other game.

## Before you work

1. Read `docs/PROJECT.md`, `docs/CONTRACT.md` and the sections of `docs/GDD.md` that your task touches.
2. If your task needs a decision that these files do not hold, ask Bruno. Do not guess. In a runner task, stop and write the question in your report.

## Commands

- `pnpm verify` before every commit. Never commit with a DIRTY verify.
- `pnpm verify --changed` while you work.
- `pnpm bu run <scenario> --seed N` for a headless scenario run. `--seeds 1..50` for a seed sweep.
- `pnpm bu triage [run folder]` prints CLEAN or DIRTY with the reasons. `pnpm bu replay <run folder>` checks the final hash again.
- `pnpm bu content-check` after a change in `content/`.
- `pnpm bu hashes --write` only when a change alters the golden hashes on purpose (rule 6 below).
- `tools/runner/run-next.sh status` shows the task queue. `queue/README.md` explains the overnight runner.
- `pnpm bu shots` and `pnpm bu perf` only when your task changes the shell. They take the browser lock. Wait for it.

## Architecture rules

1. The core (`src/core/`) has no DOM, no network, no file system, no clock and no unseeded randomness. Lint enforces this.
2. All core randomness uses the seeded generator in `src/core/rng.ts`.
3. The core changes state only through its `step` and command functions.
4. The shell never writes core state. Shell effects start from core events.
5. Content is JSON with a Zod schema in `content/`. Change it by editing the data, then run `pnpm bu content-check`.
6. A change to a stored determinism hash updates the hash in the same commit, with the reason in the commit message.
7. Amounts are integer tenths of a millilitre. Money is integer cents. Never use floats in core state.

## Ownership

- Change only the paths in your task's `owns` list.
- Lead-only paths: `src/core/contracts/`, `src/content/`, `src/shell/hook.ts`, `index.html`, `tools/`, `eslint.config.js`, `docs/PROJECT.md`, `docs/CONTRACT.md`, `CLAUDE.md`, `.claude/agents/`. Write a request in your report for a change there.

## Git

- Commit to `main` directly when the task works (its tests pass, or you saw it work). Commit only the files of your task.
- Never git push. Bruno pushes, or tells you to push.
- Never change history on `main`.
- Never commit `runs/`, `node_modules/`, `dist/` or generated files.
- Commit messages: a short subject in the imperative, then a body in STE if needed.

## Machine rules

- This PC has 4 cores, 15 GB RAM and little free disk. Keep 6 GB RAM free for Bruno by day.
- Start tool runs only through the project commands. They apply the RAM and disk gates and the out-of-memory priority.
- Never kill a process that you did not start.
- Know the usual time of each long job. At 2 times that time, check whether it is hung (Bruno's global rule).

## Evidence

- Every "done" names a run folder with `"clean": true` in `summary.json`.
- Look at every screenshot before you describe it.
- Prove a cause with a test, an event log or a replay before you fix it.

## Report format

End every task with this block:

```
STATUS: done | blocked | partial | question
RUNS: runs/<id> (CLEAN|DIRTY), ...
FILES: <changed paths>
METRICS: <numbers from the acceptance criteria, with run ids>
QUESTIONS: <decisions Bruno must make, or "none">
OPEN: <issues left, or "none">
LEAD-REQUESTS: <changes needed in lead-only paths, or "none">
```

## Writing

ASD-STE100 Simplified Technical English, STE-flavored mode: active voice, simple tenses, short sentences, one idea for each sentence. Check saved prose with `python3 ~/.claude/skills/ste-writing/ste-lint.py --fail-over 2.5 FILE`.
