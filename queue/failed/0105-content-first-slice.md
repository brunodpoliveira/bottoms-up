---
id: 0105-content-first-slice
title: Content - glasses, ingredients, garnish and the 5 recipes of the first slice
owns:
  - content/glasses.json
  - content/ingredients.json
  - content/garnishes.json
  - content/recipes.json
  - content/rules.json
depends: []
timeout_min: 60
proof:
  - pnpm bu content-check
  - pnpm verify
---

## Goal

Fill the content files for the first slice (GDD sections 5, 6 and 11). Work as the content agent: read `.claude/agents/bottoms-up-content.md` first.

## Data

1. Glasses (capacity from GDD section 6): `shot` 60 ml, `rocks` 300 ml, `highball` 350 ml, `pint` 570 ml, `martini` 200 ml.
2. Ingredients: `vodka`, `rum`, `gin`, `tequila` (kind `spirit`, 40% ABV, 20 ml/s), `orange-juice` (kind `juice`, 35 ml/s), `cola` and `tonic` (kind `mixer`, 50 ml/s), `beer` (kind `beer`, 5% ABV, 50 ml/s). Give each a plausible price for each litre. Use generic names only, no brands.
3. Garnish: `lime-wedge`.
4. Recipes (GDD section 11). 1 oz = 29.5735 ml. Round each amount to the nearest tenth of a ml: 1.5 oz = 444, 3.5 oz = 1035, 4 oz = 1183, 16 oz = 4732 tenths.
   - `screwdriver`: highball, 2 ice scoops, 1.5 oz vodka + 3.5 oz orange juice, stir, no garnish, 800 cents.
   - `cuba-libre`: highball, 2 scoops, 1.5 oz rum + 4 oz cola, build, lime wedge, 800 cents.
   - `gin-and-tonic`: highball, 2 scoops, 1.5 oz gin + 4 oz tonic, build, lime wedge, 850 cents.
   - `tequila-shot`: shot, no ice, 1.5 oz tequila, build, no garnish, 500 cents.
   - `draft-beer`: pint, no ice, 16 oz beer, build, no garnish, 600 cents.
5. In `content/rules.json`, change only `shift.menu`: list the 5 recipe ids. Do not change any other number in that file.

## Acceptance

- `pnpm bu content-check` is CLEAN. Every recipe fits its glass with its ice.
- `pnpm verify` is CLEAN. If the golden hashes change, stop with STATUS: question (this task does not own them).
- The report names the source for each recipe.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.

## Runner report (2026-12-06T21:01:37.440Z)

- Result: FAILED
- Reason: the builder reported STATUS: blocked
- Run folder: runs/task-0105-content-first-slice/20261206-180015
- Time: 1.4 min. Tokens: 0.62 M.
- The branch task/0105-content-first-slice stays for review.
