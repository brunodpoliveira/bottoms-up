// Lead-only. The event names from docs/CONTRACT.md, section 3.
// Add a name to the contract first, then here.

export const EVENT_NAMES = [
  'run_started',
  'driver_assist',
  'run_finished',
  'customer_arrived',
  'order_placed',
  'glass_placed',
  'ice_added',
  'pour_started',
  'pour_stopped',
  'spill',
  'method_done',
  'garnish_added',
  'drink_served',
  'drink_graded',
  'drink_refused',
  'mood_changed',
  'payment',
  'drunk_level_changed',
  'incident',
  'customer_left',
  'glass_dumped',
  'last_call',
  'spot_cleaned',
  'command_rejected',
  'shift_ended',
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

/** One thing that happened. `time` is the tick. */
export interface GameEvent {
  readonly time: number;
  readonly name: EventName;
  readonly detail: Readonly<Record<string, unknown>>;
}
