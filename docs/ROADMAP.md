# Roadmap — Bottoms Up

Draft 0.2, 2026-12-06. Bruno's answers of round 5 (`docs/RULINGS.md`) set the terms. The lead owns this file. It shows the way from the first slice to a prototype, then to a demo. Bruno approves each gate. The milestone table in `docs/PROJECT.md` keeps the status.

## Where we are

- M0 to M3 are done. One 5-minute shift plays in the browser, greybox, with 5 recipes.
- The bot plays seeds 1 to 10 with all drinks perfect. A hand test passed: pour, grade, tip, free drink, recipe book, spill, wrong order, summary, new shift.
- Not yet tested: the feel of hold-to-pour with a real mouse, and the difficulty for a person.

## Terms

| Term | Meaning |
|---|---|
| First slice | One shift, 5 recipes, greybox. It meets the quality bar in `docs/PROJECT.md`. |
| Prototype | Nights mode in greybox: a run of nights with cash goals and new recipes each night (Bruno, round 5). |
| Demo | One long night on a public itch.io page, with RFab art (Bruno, round 5). About 10 minutes. |

## Phase 1 — Finish the first slice

| Id | Milestone | Work | Size |
|---|---|---|---|
| — | Bruno's playtest | Bruno plays 3 shifts and gives notes: pour feel, speed, difficulty, book place, text. | 20 min of Bruno's time |
| M4 | Real-input driver and sweep | A driver that plays through the shell's layout and input mapping, with human timing errors. A 20-seed sweep with the bot and with the real-input driver. | 2 to 3 tasks |
| M4b | Tuning | Change the numbers of `content/rules.json` from Bruno's notes and the sweep. Fix the issues from the playtest (for example, the book covers 3 bottles). | 1 to 3 tasks |

**Gate A (Bruno):** the first slice plays well. Bruno ruled that the setting, the decade and the art direction come after this gate (round 4).

## Phase 2 — Prototype (greybox)

| Id | Milestone | Work | Size |
|---|---|---|---|
| M5 | Nights mode | A run of nights. Each night has a cash goal, a fired screen and a next-night screen. New recipes and ingredients each night from a night table in `content/`. Progress in local storage. | 3 to 4 tasks |
| M6 | Recipes and balance | 12 to 15 recipes, with the martini glass, stir, shake and blend. Nights 1 to 5 with a difficulty curve. The bot sweep checks that each night is possible. | 2 to 3 tasks |

**Gate B (Bruno):** nights mode is fun. Then Bruno picks the setting, the decade and the art direction. The designer agent proposes options first.

## Phase 3 — Demo: one long night

| Id | Milestone | Work | Size |
|---|---|---|---|
| M7 | The demo night | One night of about 10 minutes. It starts with a guided first customer, then the pace and the recipes grow. It ends on an end-of-demo screen with the score. | 2 to 3 tasks |
| M8 | Bar trouble | Proposed for the demo night: ID checks, cut off and refuse, pass out, dangerous combos, slurred orders. Bruno picks which ones (question 1 below). | 0 to 5 tasks |
| M8b | Skeuomorphic controls | The design key (Bruno, round 7): pick up a bottle and pour into the glass, put the drink in a shaker and shake it with the mouse, fill the blender and switch it on. The core needs a shaker and a blender as containers, and a transfer between containers. The designer agent writes the GDD section first. | 4 to 6 tasks |
| M9 | Look | RFab pictures for the bar, the customers, the bottles, the glasses and the UI. The layout stays in the same zones (GDD section 12). The `rfab` skill makes the pictures. | 3 to 5 tasks, plus RFab jobs |
| M10 | Sound | Pour sounds that change with the fill level, ice, shaker, crowd and short reactions. A volume setting. | 2 tasks, plus the sound files |
| M11 | Front end | Title screen, settings (units, volume), the end-of-demo screen, Chrome and Firefox. | 2 to 3 tasks |
| M12 | Release | `pnpm build`, a test on a slow laptop, the itch.io page and its text and pictures. Bruno uploads, or says when to upload. | 1 to 2 tasks |

**Gate C (Bruno):** the demo is ready for itch.io.

## Time

- A runner task takes 8 to 65 minutes and 2 to 14 M tokens. There is no token cap. The day window runs 1 task at a time, the night window 2.
- Phase 1: about 1 day after Bruno's notes.
- Phase 2: about 6 tasks, so 2 to 3 days of runner time, plus Bruno's playtests.
- Phase 3: about 10 to 15 tasks, so 4 to 6 days of runner time, plus the RFab jobs and Bruno's choices.

## Later (not in the demo)

- More nights in the demo or the full game.
- Endless score attack and career with upgrades (GDD sections 10.2 and 10.3).
- Regulars with story arcs across nights. One night is too short for an arc.
- Portuguese (PT-BR) text.

## Open for Bruno

1. Which bar trouble systems go in the demo night? Ask at Gate B.
2. Which sounds: RFab, a free sound library, or none in the demo? Ask before M10.
