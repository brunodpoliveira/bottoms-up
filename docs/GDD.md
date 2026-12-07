# Bottoms Up — Game Design Document

Draft 0.2, 2026-12-06. Status: for Bruno's review. Every number is a first proposal. Draft 0.2 adds the answers of round 4. Section 13 lists the open questions.

Sources: `docs/RULINGS.md` (Bruno's words) and `docs/PROJECT.md` (the intake).

## 1. Summary

Bottoms Up is a bartending game in the browser. You work the bar for one night. Customers walk up and order drinks. You look up the recipe, pick the glass, add ice, and pour each ingredient by holding the mouse button. Then you stir, shake or garnish, and serve. Accurate, fast drinks make customers happy and earn tips. Bad drinks, slow service and careless pours make them angry, sick or drunk.

Bottoms Up is an original game. It uses the same kind of mechanics as the bartending demo that Bruno played as a child. It has its own bar, its own cast and its own look.

## 2. Pillars

1. **The pour is the game.** Holding and releasing at the right moment is the core skill. It must feel tense and exact.
2. **Read the bar in one look.** The order, the glass contents and each customer's mood are always visible.
3. **Customers are people.** Each one has patience, a mood, a tolerance and sometimes a story. They react to what you serve.
4. **Mistakes are funny, not cruel.** A wrong pour can make a customer queasy, sick or asleep on the bar. The tone is comedy.
5. **Short shifts, quick restart.** A shift takes about 5 minutes. A new attempt starts in one click.

## 3. Core loop

1. A customer comes to the bar and orders a drink by name (speech bubble).
2. The player looks up the recipe in the recipe book, if needed.
3. The player puts a glass on the mat.
4. The player adds ice, if the recipe needs it.
5. The player holds the mouse on each bottle to pour. A contents panel shows each ingredient and its amount, live.
6. The player does the method step: stir, shake, blend or nothing.
7. The player adds the garnish, if any.
8. The player serves the drink. The game grades it. The customer's mood changes. The customer refuses a bad or wrong drink and keeps the order open. Else the customer pays, tips and drinks.
9. The customer orders again, waits, or leaves.

The shift ends when the clock reaches closing time. The summary shows cash, tips, grades and incidents.

## 4. Controls (mouse first)

| Action | Input |
|---|---|
| Put a glass on the mat | Click the glass on the glass shelf |
| Add ice | Click the ice bin (each click adds one scoop) |
| Pour | Hold the left button on a bottle. Release to stop. |
| Pour from the beer tap | Hold the left button on the tap handle |
| Stir, shake, blend | Click the bar spoon, the shaker or the blender |
| Garnish | Click the garnish tray item |
| Serve | Drag the glass to the customer, or click the customer while a glass is on the mat |
| Dump the glass | Click the sink (the contents are lost) |
| Recipe book | Click the book or press R. It has an A-Z list and a search box. |
| Check ID | Click the ID that a customer puts on the bar |
| Refuse service / cut off | Right-click the customer, then pick "Cut off" or "Refuse" |
| Comp a drink | Right-click the customer, then pick "On the house" before you serve |

The clock runs while the recipe book is open (Bruno, round 4). So a player who knows the recipes is faster. A career upgrade gives a cheat sheet card.

## 5. The pour

The core stores every amount in integer tenths of a millilitre. The display shows oz or ml, by the player's setting. 1 oz is 29.5735 ml. Both displays show the same stored amount.

| Rule | First value |
|---|---|
| Flow rate, spirit bottle with a speed pourer | 20 ml/s (about 1.5 oz in 2.2 s) |
| Flow rate, juice or mixer carton | 35 ml/s |
| Flow rate, soda gun or beer tap | 50 ml/s |
| Start delay (the bottle tilts) | 0.15 s with no flow |
| Drip after release | 1.5 ml over 0.2 s |
| Glass overflow | Liquid above the glass capacity spills. A spill costs the ingredient price and leaves a mess. |

The drip after release means that a skilled player lets go a little early. Bottle upgrades in career mode can change the flow rate (section 10).

## 6. Glasses, ice and methods

First slice glasses (capacity in ml):

| Glass | Capacity | Used for |
|---|---|---|
| Shot | 60 | Shots |
| Rocks | 300 | Spirits on ice, short drinks |
| Tall Collins (id `highball`) | 350 | Long drinks with a mixer. Bruno named it on 2026-12-07. |
| Pint | 570 | Beer |
| Martini | 200 | Stirred and shaken cocktails (after the first slice) |

Ice takes space. One scoop fills 60 ml of the glass capacity and adds no volume to the drink grade.

Methods: build (pour in the glass), stir, shake, blend. A recipe names one method. A missing or wrong method lowers the grade.

## 7. Grading

Each served drink gets an accuracy score from 0% to 100%.

1. **Wrong drink:** a missing main ingredient or the wrong base spirit. The drink counts as a wrong order. Score 0%.
2. **Amounts:** for each ingredient, error = |poured - target| / target. The amount score is 100% minus the volume-weighted mean error. It cannot go below 0%.
3. **Penalties** (subtracted from the amount score):
   - Extra ingredient not in the recipe: -15% each.
   - Wrong glass: -20%.
   - Ice missing or ice not wanted: -10%.
   - Wrong or missing method: -15%.
   - Missing garnish: -5%.

| Grade | Score |
|---|---|
| Perfect | 95% or more |
| Good | 85% to 94% |
| OK | 70% to 84% |
| Bad | under 70% |
| Wrong order | 0% |

**Refusal (Bruno, round 8):** the customer refuses a Bad or Wrong drink.

- The customer does not pay, does not tip and does not drink it. The drink adds no alcohol.
- The order stays open. The player can make the drink again. The waiting mood loss continues.
- The grade still changes the mood (section 8.1).
- A free drink is not spent on a refused drink.
- The bar pays the ingredients of a refused drink as waste only when a difficulty module turns on that rule. The standard rule is free (`rules.refusal.wasteCost` is false).
- `content/rules.json` lists the refused grades in `refusal.grades`.

## 8. Customers

### 8.1 Mood

Each customer has a mood meter from 0 (furious) to 100 (delighted). A customer starts between 60 and 80.

| Event | Mood change |
|---|---|
| Waiting for an order to be taken or served | -1 per second after a grace time of 15 s (patience trait changes the rate). Bruno's first playtest (2026-12-06): -2 per second after 8 s was much too fast. |
| Perfect drink | +25 |
| Good drink | +15 |
| OK drink | +5 |
| Bad drink (refused) | -15 |
| Wrong order (refused) | -35 |
| Free drink ("On the house") | +20, then the grade change. Costs the drink price. One time for each customer each night. |
| Cut off while the customer is not drunk | -30 |

At mood 0, the customer leaves without paying for the open order. An angry customer who leaves lowers the bar's reputation (career mode).

The free drink comes from Bruno's ruling: a comp is a chance to win back an angry customer, at the cost of the drink.

### 8.2 Payment and tips

The customer pays the menu price of an accepted drink. A refused drink pays nothing (section 7). The tip is:

`tip = price x tip_rate(grade) x mood_factor x speed_factor`

| Grade | tip_rate |
|---|---|
| Perfect | 25% |
| Good | 15% |
| OK | 5% |
| Bad, Wrong order | refused: no price, no tip |

- mood_factor: 0.5 at mood 0, 1.0 at mood 50, 1.5 at mood 100 (linear).
- speed_factor: 1.2 when served within 10 s of the order, 1.0 up to 25 s, 0.8 after that.
- A free drink pays no price, but it can still get a tip.

### 8.3 Alcohol, drunkenness and incidents

Each ingredient has an alcohol by volume value (ABV). A served drink adds alcohol to the customer: `ml x ABV`. Each customer has a tolerance. Alcohol leaves the body slowly during the shift.

| Drunk level | Effect |
|---|---|
| Sober | Normal |
| Tipsy | Patience up, tips up by 10% |
| Drunk | Orders become slurred (harder to read). Tips up by 20%. Small chance of a scene. |
| Queasy | Mood falls 1 per second. Warning sign over the head. Orders no more drinks: leaves after the current drink (Bruno, round 8). |
| Vomit | The customer vomits on the bar. The player must clean it (3 s, the bar spot is blocked). Cleaning cost. |
| Pass out | The customer falls asleep on the bar, drinks no more and leaves the queue. A penalty fee. The spot is blocked until a bouncer removes them. |

Dangerous combos are part of this system. Bruno's example: a shot recipe poured into a pint glass gives about 10 times the alcohol. That jumps the customer from sober to queasy, vomit or pass out. Other combos (for example, mixing certain ingredients) can make a customer queasy even when the alcohol is low. Content files list these combos.

**Cut off:** the player can refuse service to a drunk customer. A cut-off at Drunk or above gives a small reputation bonus and no mood loss for the others. A cut-off of a sober customer costs mood (section 8.1).

### 8.4 ID checks

Some customers look young. They put an ID on the bar with their order. The player clicks the ID to see the photo and the birth date. The night's date shows on the bar clock.

- Serve a minor: a fine (amount per night difficulty). Three fines end the night in nights mode.
- Refuse a minor: a small reputation bonus.
- Refuse an adult: the customer leaves angry (mood to 0).
- Later nights add fake IDs: a photo that does not match, an expired date, a wrong state seal.

### 8.5 Regulars and conversation

Regulars are named customers who come back across nights. Each regular has:
- a usual drink ("the usual"). The player must remember it or check the regulars' notes,
- a tolerance and a patience trait,
- short lines of small talk that change across nights, so a small story plays out.

Talking takes no input in the first version. The lines show in speech bubbles while the player works. A later version can add choices.

Each regular has a small story arc, told in small talk across nights. The game has no main plot (Bruno, round 4). The regulars and their arcs are original to Bottoms Up. The designer agent proposes them to Bruno after the setting is chosen.

## 9. The shift

| Item | First value |
|---|---|
| Shift length | 5 minutes of real time (a night from 21:00 to 02:00 on the bar clock) |
| Bar spots | 3 customers at the bar at a time in the first slice |
| Arrivals | Seeded random, one new customer about every 12 to 20 s while a spot is free |
| Last call | At 01:45 on the bar clock, no new customers. The open orders can still be served. |
| End | At 02:00, the summary screen shows cash, tips, grades, incidents and fines. |

## 10. Modes

Bruno ruled that all three modes are possible. Nights mode comes first after the first slice.

### 10.1 Nights (first)

- A sequence of nights. Each night has a cash goal.
- Miss the goal: you are fired, and the run ends.
- Reach the goal: the next night adds recipes, ingredients or customer types, and the goal goes up.
- Difficulty grows by: more recipes, more ingredients on the shelf, faster patience loss, more bar spots, more ID checks, fake IDs, more regulars.

### 10.2 Endless score attack

- One long shift with no closing time. Customers arrive faster over time.
- The run ends when 3 customers leave angry. The score is the cash total.
- A local high score table.

### 10.3 Career with upgrades

- Nights mode plus a shop between nights.
- Upgrades: faster or more exact pourers, a jigger tool, a bigger bar, a second ice bin, a soda gun, new bottles (they unlock recipes), a bouncer, a better bar for higher tips.
- Save data in the browser (local storage).

## 11. First slice (milestones M2 to M4)

One 5-minute shift with 5 recipes:

| Recipe | Glass | Ice | Ingredients | Method | Garnish |
|---|---|---|---|---|---|
| Screwdriver | Tall Collins | yes | 1.5 oz vodka, 3.5 oz orange juice | stir | none |
| Cuba Libre | Tall Collins | yes | 1.5 oz rum, 4 oz cola | build | lime wedge |
| Gin and Tonic | Tall Collins | yes | 1.5 oz gin, 4 oz tonic | build | lime wedge |
| Tequila Shot | Shot | no | 1.5 oz tequila | build | none |
| Draft Beer | Pint | no | 16 oz beer | build | none |

These are common public recipes. Content files hold them, so the content agent can add more without code changes.

In the first slice: the pour, glasses, ice, methods, garnish, grading, mood, tips, the free drink, the shift clock and the summary. The shot-in-a-pint combo works through the alcohol system, but only with the Queasy and Vomit levels.

Not in the first slice: ID checks, cut off, pass out, regulars, conversation, modes, upgrades, sound, final art.

## 12. Tone, look and sound

- **Rating: 16+ comedy** (Bruno, round 4). Cartoon vomit and passing out. No gore. Mild swearing only.
- **No real brands** (Bruno, round 4). Bottles use generic or invented labels. Invented labels can carry jokes.
- **Language:** English first (Bruno, round 4). All player text lives in content files from the start, so a PT-BR file can come later with no code change.
- **Setting and decade:** chosen after the first slice, together with the art (Bruno, round 4). The greybox stays neutral until then.
- **UI design key: skeuomorphism** (Bruno, round 7). Each action copies the real gesture. The player picks up a bottle and pours it into the glass. To shake, the player puts the drink in a shaker and shakes it with the mouse. For a blended drink, the player puts the ingredients in the blender, then switches it on. The designer agent writes the controls for this before the art milestone. The greybox keeps the simple clicks until then.
- **Greybox first.** The first slice uses plain shapes, flat colors and text labels. Bruno picks the art direction after the first slice plays well.
- The screen layout keeps the four key reads in fixed places: the customers and their moods (top), the glass and the contents panel (center), the bottles and tools (bottom), the clock and cash (corner).
- Sound comes after the first slice: pour sounds that change with the fill level, ice, the shaker, crowd noise, and short reaction sounds.

## 13. Open for Bruno

1. The setting and decade of the bar. Ask after the first slice plays well, together with the art direction.
2. The cast of regulars and their arcs. Ask after the setting is chosen.
3. The numbers in sections 5 to 9. A playtest of the first slice tunes them.
