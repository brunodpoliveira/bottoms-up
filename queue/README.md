# Task queue

The overnight runner reads this folder. Milestone M1 builds the runner (`tools/runner/run-next.sh` and a systemd user timer). Until M1 is done, nothing reads the queue.

- `todo/`: tasks that wait. The runner picks the oldest one whose `depends` are all in `done/`.
- `doing/`: tasks that run now.
- `done/`, `failed/`: finished tasks, with the reasons appended.
- `PAUSE`: while this file exists, the runner starts nothing.

Write each task from `TASK-TEMPLATE.md`. A task takes 60 to 90 minutes of agent work and names its paths, its proof commands and a measurable acceptance. Rules: `/home/pc/MEGA/code/agent-project-blueprint/AGENT-WORKFLOW.md`, section 4.
