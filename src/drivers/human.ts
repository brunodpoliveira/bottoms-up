// The real-input driver (task 0301, milestone M4): a simulated player at one skill level.
// It looks at the bar, moves the mouse to a region of the screen, clicks or holds, and makes timing mistakes.
// It never builds a core command. It sends input events through the shell input module (`handleInput`)
// and returns the commands that `handleInput` gives. So a seed sweep tests the mouse mapping too.
// It cheats in no way, so it adds no `driver_assist` event.

import type { ContentBundle, Recipe } from '../content/schema.ts';
import { chance, createRng, nextInt, type Command, type Customer, type GameState, type Method, type RngState, type StepContext } from '../core/index.ts';
import { handleInput, initialInput, type InputEvent, type InputState } from '../shell/input.ts';
import { computeLayout, type Layout, type Region } from '../shell/layout.ts';
import type { Driver } from './driver.ts';

/** One skill level. These numbers are driver constants, not game content. */
export interface HumanProfile {
  readonly name: string;
  /** The delay between two actions, in ticks (both ends included). */
  readonly delayMin: number;
  readonly delayMax: number;
  /** The release of a pour is early or late by up to this many ticks. */
  readonly releaseErrorTicks: number;
  /** The chance (‰) to forget the method, and the chance to forget the garnish, of one drink. */
  readonly forgetPermille: number;
  /** Ticks with the recipe book open before the first drink of each recipe. 0: never opens the book. */
  readonly bookTicks: number;
}

export const HUMAN_PROFILES = {
  expert: { name: 'expert', delayMin: 12, delayMax: 20, releaseErrorTicks: 3, forgetPermille: 0, bookTicks: 0 },
  average: { name: 'average', delayMin: 20, delayMax: 40, releaseErrorTicks: 8, forgetPermille: 20, bookTicks: 0 },
  novice: { name: 'novice', delayMin: 35, delayMax: 70, releaseErrorTicks: 15, forgetPermille: 60, bookTicks: 180 },
} as const satisfies Record<string, HumanProfile>;

export type HumanProfileName = keyof typeof HUMAN_PROFILES;

/** The driver seed is the run seed mixed with this salt, so the driver and the core draw different numbers. */
export const HUMAN_SEED_SALT = 0x5eed;

/** A click holds the button for this many ticks (both ends included). */
const CLICK_HOLD = { min: 3, max: 6 } as const;
/** The jitter of a pointer position: up to this part of the half size of the region, in ‰. */
const JITTER_PERMILLE = 600;

/** One input event at a tick. The driver log keeps these, so a test can replay them. */
export interface TimedInput {
  readonly tick: number;
  readonly event: InputEvent;
}

export interface HumanDriver extends Driver {
  readonly profile: HumanProfile;
  /** Every input event that the driver sent, in order. */
  readonly log: readonly TimedInput[];
}

type Step =
  | { readonly kind: 'book' }
  | { readonly kind: 'glass' }
  | { readonly kind: 'ice' }
  | { readonly kind: 'pour'; readonly ingredientId: string; readonly amountTenthsMl: number }
  | { readonly kind: 'method'; readonly method: Exclude<Method, 'build'> }
  | { readonly kind: 'garnish'; readonly garnishId: string }
  | { readonly kind: 'serve' };

/** The plan of one drink. */
interface Plan {
  readonly recipe: Recipe;
  customerId: number;
  readonly steps: readonly Step[];
  next: number;
}

/** The customers with an open order: the lowest mood first, then the oldest order, then the lowest id. */
function byNeed(state: GameState): Customer[] {
  return state.customers
    .filter((c) => c.order !== null)
    .sort((a, b) => a.mood - b.mood || a.order!.placedTick - b.order!.placedTick || a.id - b.id);
}

/**
 * The ticks of flow (after the start delay) that give the amount nearest to `goal`.
 * The same rule as the bartender bot: stop at the first tick that reaches the goal, or one tick before it when that is nearer.
 */
function flowTicksFor(goal: number, rateTenthsMlPerSec: number): number {
  if (goal <= 0 || rateTenthsMlPerSec <= 0) return 0;
  const poured = (e: number): number => Math.floor((e * rateTenthsMlPerSec) / 60);
  let e = Math.ceil((goal * 60) / rateTenthsMlPerSec);
  while (poured(e) < goal) e += 1;
  while (e > 0 && poured(e - 1) >= goal) e -= 1;
  const over = poured(e) - goal;
  const under = goal - poured(e - 1);
  return e > 0 && under <= over ? e - 1 : e;
}

/** Makes a simulated player at one skill level. The same seed gives the same run. */
export function makeHumanDriver(profile: HumanProfile, seed: number): HumanDriver {
  const rng: RngState = createRng((seed ^ HUMAN_SEED_SALT) | 0);
  let input: InputState = initialInput();
  let layout: Layout | null = null;
  let layoutOf: ContentBundle | null = null;
  /** Input events planned for later ticks, in tick order. */
  const queue: TimedInput[] = [];
  const log: TimedInput[] = [];
  let plan: Plan | null = null;
  let nextActionTick = 0;
  let idle = true;
  const seenRecipes = new Set<string>();

  const delay = (): number => nextInt(rng, profile.delayMin, profile.delayMax);

  function regionOf(kind: Region['kind'], key?: string | number): Region {
    const r = layout!.regions.find((x) => x.kind === kind && (key === undefined || x.id === key || x.index === key));
    if (!r) throw new Error(`human driver: no ${kind} region for ${String(key)}`);
    return r;
  }

  /** A point inside the region: the center plus a seeded jitter. */
  function pointIn(r: Region): { x: number; y: number } {
    const jx = Math.floor(((r.w / 2) * JITTER_PERMILLE) / 1000);
    const jy = Math.floor(((r.h / 2) * JITTER_PERMILLE) / 1000);
    return { x: Math.floor(r.x + r.w / 2) + nextInt(rng, -jx, jx), y: Math.floor(r.y + r.h / 2) + nextInt(rng, -jy, jy) };
  }

  /** Puts events in the queue. The next action comes a seeded delay after the last of them. */
  function schedule(events: readonly TimedInput[]): void {
    queue.push(...events);
    queue.sort((a, b) => a.tick - b.tick);
    nextActionTick = events[events.length - 1]!.tick + delay();
  }

  /** Move to the region, press, and let go after a short hold. */
  function click(r: Region, tick: number): void {
    const p = pointIn(r);
    const hold = nextInt(rng, CLICK_HOLD.min, CLICK_HOLD.max);
    schedule([
      { tick, event: { type: 'move', button: 0, ...p } },
      { tick, event: { type: 'down', button: 0, ...p } },
      { tick: tick + hold, event: { type: 'up', button: 0, ...p } },
    ]);
  }

  /** Hold the button on the bottle, and let go when the expected amount is in, plus a release error. */
  function pour(step: Extract<Step, { kind: 'pour' }>, tick: number, ctx: StepContext): void {
    const rules = ctx.content.rules.pour;
    const rate = ctx.content.ingredients.find((i) => i.id === step.ingredientId)?.flowTenthsMlPerSec ?? 0;
    const e = flowTicksFor(step.amountTenthsMl - rules.dripTenthsMl, rate);
    // A pour_stop at tick T keeps the flow of the ticks before T, so the release is one tick after the last flow tick.
    const ideal = tick + rules.startDelayTicks + e + 1;
    const err = nextInt(rng, -profile.releaseErrorTicks, profile.releaseErrorTicks);
    const release = Math.max(tick + 1, ideal + err);
    const p = pointIn(regionOf('bottle', step.ingredientId));
    schedule([
      { tick, event: { type: 'move', button: 0, ...p } },
      { tick, event: { type: 'down', button: 0, ...p } },
      { tick: release, event: { type: 'up', button: 0, ...p } },
    ]);
  }

  /** Opens the book with the r key, reads it, and closes it with Escape. The clock runs. */
  function readBook(tick: number): void {
    schedule([
      { tick, event: { type: 'key', key: 'r' } },
      { tick: tick + profile.bookTicks, event: { type: 'key', key: 'Escape' } },
    ]);
  }

  function makePlan(state: GameState, customer: Customer, ctx: StepContext): Plan | null {
    const recipe = ctx.content.recipes.find((r) => r.id === customer.order!.recipeId);
    if (!recipe) return null;
    // The rolls happen in a fixed order for each plan: method, then garnish.
    const forgetMethod = recipe.method !== 'build' && chance(rng, profile.forgetPermille);
    const forgetGarnish = recipe.garnishId !== null && chance(rng, profile.forgetPermille);
    const steps: Step[] = [];
    if (profile.bookTicks > 0 && !seenRecipes.has(recipe.id)) steps.push({ kind: 'book' });
    seenRecipes.add(recipe.id);
    steps.push({ kind: 'glass' });
    for (let i = 0; i < recipe.iceScoops; i++) steps.push({ kind: 'ice' });
    for (const ing of recipe.ingredients) steps.push({ kind: 'pour', ingredientId: ing.ingredientId, amountTenthsMl: ing.amountTenthsMl });
    if (recipe.method !== 'build' && !forgetMethod) steps.push({ kind: 'method', method: recipe.method });
    if (recipe.garnishId !== null && !forgetGarnish) steps.push({ kind: 'garnish', garnishId: recipe.garnishId });
    steps.push({ kind: 'serve' });
    return { recipe, customerId: customer.id, steps, next: 0 };
  }

  /**
   * Keeps the plan on a customer who still waits for this recipe.
   * When the customer left, the drink goes to the customer with the most need who ordered the same recipe.
   */
  function retarget(state: GameState, p: Plan): boolean {
    const wants = (c: Customer): boolean => c.order !== null && c.order.recipeId === p.recipe.id;
    const current = state.customers.find((c) => c.id === p.customerId);
    if (current && wants(current)) return true;
    const other = byNeed(state).find(wants);
    if (!other) return false;
    p.customerId = other.id;
    return true;
  }

  /** Chooses and schedules the next action at this tick. Returns false when there is nothing to do. */
  function act(state: GameState, ctx: StepContext): boolean {
    const tick = state.tick;
    const glassOnMat = state.station.glassId !== null;

    if (plan && !retarget(state, plan)) {
      // Nobody waits for this drink now. A glass on the mat goes into the sink.
      plan = null;
      if (glassOnMat) {
        if (state.drip) return true;
        click(regionOf('sink'), tick);
        return true;
      }
    }

    if (!plan) {
      if (glassOnMat) {
        if (state.drip) return true;
        click(regionOf('sink'), tick);
        return true;
      }
      // No new customer sits at a dirty spot. After last call no new customer comes, so cleaning has no use.
      const dirty = state.spots.findIndex((s) => s.dirty && s.customerId === null);
      if (dirty !== -1 && state.phase === 'open') {
        click(regionOf('customer', dirty), tick);
        return true;
      }
      const customer = byNeed(state)[0];
      if (!customer) return false;
      plan = makePlan(state, customer, ctx);
      if (!plan) return false;
    }

    const step = plan.steps[plan.next]!;
    switch (step.kind) {
      case 'book':
        readBook(tick);
        break;
      case 'glass':
        click(regionOf('glass', plan.recipe.glassId), tick);
        break;
      case 'ice':
        click(regionOf('ice'), tick);
        break;
      case 'pour':
        pour(step, tick, ctx);
        break;
      case 'method':
        click(regionOf('method', step.method), tick);
        break;
      case 'garnish':
        click(regionOf('garnish', step.garnishId), tick);
        break;
      case 'serve': {
        // The player sees the drip and waits for its end, so all of it goes into the glass.
        if (state.drip) return true;
        const customer = state.customers.find((c) => c.id === plan!.customerId)!;
        click(regionOf('customer', customer.spot), tick);
        break;
      }
    }
    plan.next += 1;
    if (plan.next >= plan.steps.length) plan = null;
    return true;
  }

  /** Sends one event through the shell input module and collects its commands. */
  function send(ev: TimedInput, state: GameState, ctx: StepContext, out: Command[]): void {
    log.push(ev);
    const res = handleInput(input, ev.event, layout!, state, ctx.content.recipes);
    input = res.input;
    out.push(...res.commands);
  }

  return {
    name: `human-${profile.name}`,
    structural: false,
    profile,
    log,
    commands(state, ctx) {
      if (layoutOf !== ctx.content) {
        layout = computeLayout(ctx.content);
        layoutOf = ctx.content;
      }
      const out: Command[] = [];
      const tick = state.tick;

      // The player is still busy with an action: send the events of this tick.
      if (queue.length > 0) {
        while (queue.length > 0 && queue[0]!.tick <= tick) send(queue.shift()!, state, ctx, out);
        return out;
      }
      // The shift is over: the summary screen shows. Cleaning blocks every action.
      if (state.phase === 'closed' || tick < state.busyUntilTick || tick < nextActionTick) return out;

      // A player who waited sees the new work, then reacts after a delay.
      if (idle) {
        if (!hasWork(state)) return out;
        idle = false;
        nextActionTick = tick + delay();
        return out;
      }
      if (!act(state, ctx)) {
        idle = true;
        return out;
      }
      while (queue.length > 0 && queue[0]!.tick <= tick) send(queue.shift()!, state, ctx, out);
      return out;
    },
  };

  function hasWork(state: GameState): boolean {
    if (plan || state.station.glassId !== null) return true;
    if (state.phase === 'open' && state.spots.some((s) => s.dirty && s.customerId === null)) return true;
    return state.customers.some((c) => c.order !== null);
  }
}

export function makeHumanDriverFor(name: HumanProfileName): (seed: number) => HumanDriver {
  return (seed) => makeHumanDriver(HUMAN_PROFILES[name], seed);
}
