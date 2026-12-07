// Lead-only. The state, command and config types of the core (M2 contract, 2026-12-06; refusals 2026-12-07).
// Design source: docs/GDD.md sections 5 to 9 and 11. Tuning numbers live in content/rules.json.

import type { ContentBundle } from '../../content/schema.ts';
import type { GameEvent } from './events.ts';

/** The core runs at a fixed 60 Hz tick. */
export const TICK_HZ = 60;

/** The seeded generator state. One unsigned 32-bit integer. */
export interface RngState {
  s: number;
}

export type Method = 'build' | 'stir' | 'shake' | 'blend';
export type Grade = 'perfect' | 'good' | 'ok' | 'bad' | 'wrong';
export const GRADES: readonly Grade[] = ['perfect', 'good', 'ok', 'bad', 'wrong'];
/** The first slice has no `pass_out` (GDD section 11). */
export type DrunkLevel = 'sober' | 'tipsy' | 'drunk' | 'queasy' | 'vomit';
export const DRUNK_LEVELS: readonly DrunkLevel[] = ['sober', 'tipsy', 'drunk', 'queasy', 'vomit'];
/** open: customers arrive. last_call: no new arrivals. closed: the shift is over, commands are rejected. */
export type Phase = 'open' | 'last_call' | 'closed';

/** One ingredient in the glass. Kept in the order of the first pour. */
export interface GlassContent {
  ingredientId: string;
  tenthsMl: number;
}

/** The glass on the mat. `glassId: null` means the mat is empty. */
export interface Station {
  glassId: string | null;
  iceScoops: number;
  contents: GlassContent[];
  /** Methods done on this glass, in order (stir, shake, blend). `build` is never stored. */
  methods: Method[];
  garnishIds: string[];
}

/** A pour in progress: the player holds the button on a bottle. */
export interface PourState {
  ingredientId: string;
  startTick: number;
  /** Total poured by this pour so far, including any spill. */
  pouredTenthsMl: number;
  /** Total spill of this pour so far. The spill cost rounds down once, on this total. */
  spilledTenthsMl: number;
}

/** The drip after the player lets go (GDD section 5). */
export interface DripState {
  ingredientId: string;
  stopTick: number;
  drippedTenthsMl: number;
  /** Total spill of this drip so far. The spill cost rounds down once, on this total. */
  spilledTenthsMl: number;
}

export interface Order {
  recipeId: string;
  placedTick: number;
}

export interface Customer {
  id: number;
  spot: number;
  arrivedTick: number;
  /** 0 to 100. */
  mood: number;
  /** The open order, or null while the customer drinks or waits to leave. */
  order: Order | null;
  /** Mood does not fall before this tick (grace time after each order). */
  graceUntilTick: number;
  /** When the customer decides to order again or leave. Null while an order is open. */
  nextDecisionTick: number | null;
  compUsed: boolean;
  /** Pure alcohol in the body, in tenths of a millilitre. */
  alcoholTenthsMl: number;
  drunkLevel: DrunkLevel;
  drinksServed: number;
}

export interface Spot {
  customerId: number | null;
  /** True after a customer vomits here. The player must clean it before a new customer sits. */
  dirty: boolean;
}

export interface ShiftStats {
  served: number;
  grades: Record<Grade, number>;
  revenueCents: number;
  tipsCents: number;
  spillCents: number;
  wasteCents: number;
  cleaningCents: number;
  comps: number;
  /** Customers who left at mood 0. */
  walkouts: number;
  /** Vomit incidents. */
  incidents: number;
  /** Drinks that a customer refused (Bruno, round 8). */
  refused: number;
}

/**
 * All game state. Integers only: amounts in tenths of a millilitre,
 * money in cents, time in ticks. `hashState` refuses floats.
 */
export interface GameState {
  readonly version: 2;
  readonly seed: number;
  tick: number;
  rng: RngState;
  phase: Phase;
  /** Revenue + tips - spill - waste - cleaning. Can go below 0. */
  cashCents: number;
  nextCustomerId: number;
  /** The tick of the next arrival roll. */
  nextArrivalTick: number;
  spots: Spot[];
  /** The customers at the bar now. A customer who leaves is removed. */
  customers: Customer[];
  station: Station;
  pour: PourState | null;
  drip: DripState | null;
  /** The player is busy (cleaning) until this tick. Commands before it are rejected. */
  busyUntilTick: number;
  stats: ShiftStats;
}

/** A player or driver command (GDD section 4). The recipe book is shell-only: it has no command. */
export type Command =
  | { readonly kind: 'noop' }
  | { readonly kind: 'place_glass'; readonly glassId: string }
  | { readonly kind: 'add_ice' }
  | { readonly kind: 'pour_start'; readonly ingredientId: string }
  | { readonly kind: 'pour_stop' }
  | { readonly kind: 'do_method'; readonly method: Exclude<Method, 'build'> }
  | { readonly kind: 'add_garnish'; readonly garnishId: string }
  | { readonly kind: 'serve'; readonly customerId: number; readonly comp: boolean }
  | { readonly kind: 'dump' }
  | { readonly kind: 'clean_spot'; readonly spot: number };

export type CommandKind = Command['kind'];
export type StationCommand = Extract<Command, { kind: 'place_glass' | 'add_ice' | 'pour_start' | 'pour_stop' | 'do_method' | 'add_garnish' | 'dump' }>;

/** A command and the tick at which it applies. Replay files store a list of these. */
export interface TimedCommand {
  readonly tick: number;
  readonly command: Command;
}

export interface GameConfig {
  readonly seed: number;
}

/** What `step` needs besides the state. The content is checked data, read-only. */
export interface StepContext {
  readonly content: ContentBundle;
}

export interface StepResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

/** The result of grading one drink (GDD section 7). */
export interface GradeResult {
  /** 0 to 100. */
  scorePct: number;
  grade: Grade;
  /** Short codes, for example `wrong_glass`, `extra:cola`, `missing_garnish`. */
  penalties: string[];
}
