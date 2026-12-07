// The glass on the mat: glass, ice, pour, drip, spill, methods, garnish, dump (GDD sections 5 and 6).
// All amounts are integer tenths of a millilitre. All money is integer cents.

import type { Ingredient } from '../content/schema.ts';
import type { GameEvent } from './contracts/events.ts';
import type { GameState, GlassContent, Station, StationCommand, StepContext } from './contracts/types.ts';
import { emit, reject } from './emit.ts';

/** One litre in tenths of a millilitre. */
const TENTHS_PER_LITRE = 10000;

function findIngredient(ctx: StepContext, id: string): Ingredient | undefined {
  return ctx.content.ingredients.find((i) => i.id === id);
}

function capacityOf(state: GameState, ctx: StepContext): number {
  const glass = ctx.content.glasses.find((g) => g.id === state.station.glassId);
  return glass ? glass.capacityTenthsMl : 0;
}

function liquidOf(station: Station): number {
  let sum = 0;
  for (const c of station.contents) sum += c.tenthsMl;
  return sum;
}

/** The free space of the glass on the mat: capacity - ice - liquid. Never below 0. */
function freeSpace(state: GameState, ctx: StepContext): number {
  const free = capacityOf(state, ctx) - state.station.iceScoops * ctx.content.rules.ice.scoopTenthsMl - liquidOf(state.station);
  return free > 0 ? free : 0;
}

/** The cost in cents of an amount of one ingredient, rounded down. */
function costCents(amountTenthsMl: number, priceCentsPerLitre: number): number {
  return Math.floor((amountTenthsMl * priceCentsPerLitre) / TENTHS_PER_LITRE);
}

/**
 * Adds `amount` of an ingredient to the glass. Liquid above the free space spills.
 * Returns the spill. The caller charges the spill cost.
 */
function addLiquid(state: GameState, ctx: StepContext, ingredientId: string, amount: number): number {
  if (amount <= 0) return 0;
  const free = freeSpace(state, ctx);
  const toGlass = amount < free ? amount : free;
  if (toGlass > 0) {
    const entry = state.station.contents.find((c) => c.ingredientId === ingredientId);
    if (entry) entry.tenthsMl += toGlass;
    else state.station.contents.push({ ingredientId, tenthsMl: toGlass });
  }
  return amount - toGlass;
}

/**
 * Adds liquid from a pour or a drip (the `source`), then charges its spill.
 * The source keeps its total spill, so the cost of one pour or drip rounds down one time.
 */
function flow(
  state: GameState,
  ctx: StepContext,
  events: GameEvent[],
  source: { ingredientId: string; spilledTenthsMl: number },
  amount: number,
): void {
  const spilled = addLiquid(state, ctx, source.ingredientId, amount);
  if (spilled <= 0) return;
  const price = findIngredient(ctx, source.ingredientId)?.priceCentsPerLitre ?? 0;
  const before = source.spilledTenthsMl;
  const after = before + spilled;
  source.spilledTenthsMl = after;
  const cost = costCents(after, price) - costCents(before, price);
  state.stats.spillCents += cost;
  state.cashCents -= cost;
  emit(state, events, 'spill', { ingredientId: source.ingredientId, amountTenthsMl: spilled });
}

/** Ends the drip at once. Its remaining amount goes into the glass. */
function finishDrip(state: GameState, ctx: StepContext, events: GameEvent[]): void {
  const drip = state.drip;
  if (!drip) return;
  const remaining = ctx.content.rules.pour.dripTenthsMl - drip.drippedTenthsMl;
  drip.drippedTenthsMl += remaining;
  flow(state, ctx, events, drip, remaining);
  state.drip = null;
}

/** Applies one station command to the draft state. Rejects a command that is not possible now. */
export function stationCommand(state: GameState, cmd: StationCommand, ctx: StepContext, events: GameEvent[]): void {
  const st = state.station;
  switch (cmd.kind) {
    case 'place_glass': {
      if (!ctx.content.glasses.some((g) => g.id === cmd.glassId)) return reject(state, events, cmd.kind, 'unknown_glass');
      if (st.glassId !== null) return reject(state, events, cmd.kind, 'glass_on_mat');
      st.glassId = cmd.glassId;
      emit(state, events, 'glass_placed', { glassId: cmd.glassId });
      return;
    }
    case 'add_ice': {
      if (st.glassId === null) return reject(state, events, cmd.kind, 'no_glass');
      const ice = ctx.content.rules.ice;
      if (st.iceScoops >= ice.maxScoops) return reject(state, events, cmd.kind, 'ice_full');
      if ((st.iceScoops + 1) * ice.scoopTenthsMl + liquidOf(st) > capacityOf(state, ctx)) {
        return reject(state, events, cmd.kind, 'no_space');
      }
      st.iceScoops += 1;
      emit(state, events, 'ice_added', { scoops: st.iceScoops });
      return;
    }
    case 'pour_start': {
      if (st.glassId === null) return reject(state, events, cmd.kind, 'no_glass');
      if (!findIngredient(ctx, cmd.ingredientId)) return reject(state, events, cmd.kind, 'unknown_ingredient');
      if (state.pour !== null) return reject(state, events, cmd.kind, 'already_pouring');
      finishDrip(state, ctx, events);
      state.pour = { ingredientId: cmd.ingredientId, startTick: state.tick, pouredTenthsMl: 0, spilledTenthsMl: 0 };
      emit(state, events, 'pour_started', { ingredientId: cmd.ingredientId });
      return;
    }
    case 'pour_stop': {
      const pour = state.pour;
      if (pour === null) return reject(state, events, cmd.kind, 'not_pouring');
      emit(state, events, 'pour_stopped', { ingredientId: pour.ingredientId, amountTenthsMl: pour.pouredTenthsMl });
      state.pour = null;
      state.drip = { ingredientId: pour.ingredientId, stopTick: state.tick, drippedTenthsMl: 0, spilledTenthsMl: 0 };
      return;
    }
    case 'do_method': {
      if (st.glassId === null) return reject(state, events, cmd.kind, 'no_glass');
      if (st.contents.length === 0) return reject(state, events, cmd.kind, 'empty_glass');
      st.methods.push(cmd.method);
      emit(state, events, 'method_done', { method: cmd.method });
      return;
    }
    case 'add_garnish': {
      if (st.glassId === null) return reject(state, events, cmd.kind, 'no_glass');
      if (!ctx.content.garnishes.some((g) => g.id === cmd.garnishId)) return reject(state, events, cmd.kind, 'unknown_garnish');
      if (st.garnishIds.includes(cmd.garnishId)) return reject(state, events, cmd.kind, 'garnish_on_glass');
      st.garnishIds.push(cmd.garnishId);
      emit(state, events, 'garnish_added', { garnishId: cmd.garnishId });
      return;
    }
    case 'dump': {
      if (st.glassId === null) return reject(state, events, cmd.kind, 'no_glass');
      const cost = contentsCostCents(st.contents, ctx);
      state.stats.wasteCents += cost;
      state.cashCents -= cost;
      emit(state, events, 'glass_dumped', { contents: st.contents.map((c) => ({ ...c })) });
      clearMat(state);
      return;
    }
  }
}

/** The ingredient cost of glass contents. The cost of the whole glass rounds down one time, as the spill cost of one pour does. */
export function contentsCostCents(contents: readonly GlassContent[], ctx: StepContext): number {
  let costTimesLitre = 0;
  for (const c of contents) costTimesLitre += c.tenthsMl * (findIngredient(ctx, c.ingredientId)?.priceCentsPerLitre ?? 0);
  return Math.floor(costTimesLitre / TENTHS_PER_LITRE);
}

/** Advances the pour and the drip by one tick. Liquid above the free space of the glass spills. */
export function stationTick(state: GameState, ctx: StepContext, events: GameEvent[]): void {
  const rules = ctx.content.rules.pour;
  const pour = state.pour;
  if (pour) {
    const e = state.tick - pour.startTick - rules.startDelayTicks;
    if (e > 0) {
      const rate = findIngredient(ctx, pour.ingredientId)?.flowTenthsMlPerSec ?? 0;
      const total = Math.floor((e * rate) / 60);
      const delta = total - pour.pouredTenthsMl;
      pour.pouredTenthsMl = total;
      flow(state, ctx, events, pour, delta);
    }
  }
  const drip = state.drip;
  if (drip) {
    const k = state.tick - drip.stopTick + 1;
    const total = Math.floor((k * rules.dripTenthsMl) / rules.dripTicks);
    const delta = total - drip.drippedTenthsMl;
    drip.drippedTenthsMl = total;
    flow(state, ctx, events, drip, delta);
    if (k >= rules.dripTicks) state.drip = null;
  }
}

function clearMat(state: GameState): void {
  state.station = { glassId: null, iceScoops: 0, contents: [], methods: [], garnishIds: [] };
  state.pour = null;
  state.drip = null;
}

/**
 * Takes the glass off the mat for `serve`: returns the station as it is and leaves an empty mat.
 * It stops a pour or a drip. Liquid that did not reach the glass yet is lost.
 */
export function takeGlass(state: GameState): Station {
  const st = state.station;
  const copy: Station = {
    glassId: st.glassId,
    iceScoops: st.iceScoops,
    contents: st.contents.map((c) => ({ ...c })),
    methods: [...st.methods],
    garnishIds: [...st.garnishIds],
  };
  clearMat(state);
  return copy;
}
