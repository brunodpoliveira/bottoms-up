# Rulings

The ledger of Bruno's decisions, by round. Each round keeps Bruno's own words. Agents add rounds at the end. Never edit an old round. A later round can overrule an earlier one, and it says so.

## Round 0 — the request (2026-12-06)

> so, bottoms up is my attempt at recreating a game i played the demo of in my childhood, last call. the first step is to setup the agents (see /home/pc/MEGA/code/agent-project-blueprint folder), setup the git repository, a initial draft for the game design document. feel free to interrogate me to get more details and hone in the details before any code is setup

Ruling by the agent, accepted as the base rule: Bottoms Up is an **original** bartending game in the same genre. It uses the same kind of mechanics (hold to pour, a recipe book, customers who order). It does not copy the name, art, characters, UI layout or look of Last Call.

## Round 1 — platform, pour, art, repo (2026-12-06)

| Question | Bruno's answer |
|---|---|
| Platform and stack | Browser, TypeScript + Canvas (recommended option) |
| Pour mechanic | "hold to pour, in ounces or ml/l" |
| Art direction | Greybox first, decide later |
| Repo | `~/MEGA/code/bottoms-up` + private GitHub repo |

## Round 2 — units, first slice, customers, progression (2026-12-06)

| Question | Bruno's answer |
|---|---|
| Units | Setting: oz or ml (recommended option) |
| First slice | One shift, 5 recipes (recommended option) |
| Customer systems | Mood meter + tips, ID checks, Drunkenness / cut off, Conversation / regulars. Also, verbatim below. |
| Progression | "nights with cash goals, endless score attack, career with upgrades are all possibilities (also allows us to introduce more drinks by adding ingredients, and increaase difficulty)" |

Customer systems, Bruno's words:

> you can give a free drink to a customer to get a pissed-off customer better; a chance to recuperate lost mood
> mood meter is affected by the drink quality: higher accuracy is better, wrong order drops it off; some combos can make the patron queazy/vomit/pass out (i.e serving a pint shot drink in a large glass)

## Round 3 — agents and process (2026-12-06)

| Question | Bruno's answer |
|---|---|
| Agents | bottoms-up-game (dev), bottoms-up-designer, overnight runner (blueprint M1), content/recipe agent |
| Agent hours | Day 1 slot, night 2 slots (recommended option) |
| Branches | Commit to main directly |
| First mode after the first slice | Nights with cash goals (recommended option) |

## Round 4 — the open questions of GDD draft 0.1 (2026-12-06)

| Question | Bruno's answer |
|---|---|
| Does the clock stop while the recipe book is open? | Clock runs (recommended option) |
| Real brand names? | No, generic or invented (recommended option) |
| Setting and decade of the bar | Decide after the first slice |
| Story across nights | Regulars' arcs only (recommended option) |
| Content rating | 16+ comedy (recommended option) |
| Languages | English first, PT-BR later (recommended option) |
| Nightly limit for the runner | Cap by tokens: 20 M tokens a night (recommended option) |
| UPS and crashes | Has a UPS, stable |

## Round 5 — roadmap to a prototype and a demo (2026-12-06)

| Question | Bruno's answer |
|---|---|
| What is the prototype? | Nights mode only: a run of nights with cash goals and new recipes each night, greybox |
| Who sees the demo, and where? | A public itch.io page (recommended option) |
| Where does the demo art come from? | RFab tools (recommended option) |
| How long is the demo? | One long night |
| Runner stop at the token cap during a task | Not now |

## Round 6 — the token cap (2026-12-06)

| Question | Bruno's answer |
|---|---|
| Token cap of the runner | "remove the token cap for good, it's useless" |

## Round 7 — first playtest and the UI design key (2026-12-06)

| Topic | Bruno's words |
|---|---|
| Mood | "the patron's mood falls in seconds, which is insane behavior" |
| Recipe book | "it's also impossible to see how many mls i've poured with the recipe menu on, which means i need to keep opening it then closing it (which makes the patron mood decrease thing even worse)" |
| UI design key (later, not now) | "the design key for the ui/ux is skeumorphism; to shake you actually put the drink in a shaker. you pick up the bottle and pour it into the cup, put the ingredients into a blender and then activate the blender, and so on etc" |
| Shaker | "put the drink in a shaker and actually shake it with the mouse" |

Lead actions on 2026-12-06: the mood now starts at 60 to 80 and falls 1 point each second after 15 s (was 50 to 70, 2 points after 8 s). The book moved to the empty area left of the mat, so it covers no bottle and no panel.

## Round 8 — refused drinks (2026-12-07)

Bruno's words: "it's kinda weird that the client keeps drinking the wrong order; make sure they don't, and that they stop drinking if they vomit/pass out/don't like the drink".

| Question | Bruno's answer |
|---|---|
| What happens to the order after a refused drink? | The order stays open (recommended option) |
| Which grades does the customer refuse? | Wrong and Bad (recommended option) |
| Who pays the ingredients of a refused drink? | "the bar can pay or be free depending on difficulty module activated/deactivated; standard is free" |
| Does a queasy customer order again? | No, no more orders (recommended option) |

Lead actions on 2026-12-07:

- A refused drink pays nothing and adds no alcohol. The grade still changes the mood. A free drink is not spent.
- The new rule `rules.refusal` has the grades and the waste flag. The flag is false. A difficulty module can set it later.
- A queasy customer leaves at the next decision.
- A customer who vomits already left before this change. Pass out is not in the game yet (M8).
