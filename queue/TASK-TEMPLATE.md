---
id: 0012-short-slug
title: One line that says what the task changes
owns:
  - path/to/module/file-or-glob
  - path/to/tests/for-it
depends: [0008-other-task]
timeout_min: 75
proof:
  - pnpm verify --changed
  - pnpm bu run shift --seeds 1..20
---

## Goal

Two or three sentences: what changes for the user, and why.

## Acceptance

- A number or an observable fact, with the event or command that shows it.
- A regression rule: what must stay the same, compared with the last nightly run.

## Notes

- Links to the design text, earlier runs or replay files.
- Decisions already made by the user (copy from docs/PROJECT.md).

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.
