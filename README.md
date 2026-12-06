# Bottoms Up

An original bartending game in the browser. Read the order, pick the glass, hold to pour, serve, and keep the bar happy until closing time.

Status: milestone M0 (the harness) is done. The core is empty. The next step is M1 (the overnight runner) or M2 (the core of the first slice).

```bash
pnpm install
pnpm verify
pnpm bu run idle --seed 1
```

| File | Content |
|---|---|
| [docs/GDD.md](docs/GDD.md) | The game design document |
| [docs/RULINGS.md](docs/RULINGS.md) | Bruno's decisions, by round |
| [docs/PROJECT.md](docs/PROJECT.md) | Intake answers, machine budget, milestones |
| [docs/CONTRACT.md](docs/CONTRACT.md) | Module ownership, events, budgets, units |
| [CLAUDE.md](CLAUDE.md) | Rules for every agent in this repo |
| [.claude/agents/](.claude/agents/) | The game, designer and content agents |
| [queue/](queue/) | The task queue for the overnight runner (M1) |

Stack: TypeScript, Canvas 2D, Vite, Vitest, pnpm.
