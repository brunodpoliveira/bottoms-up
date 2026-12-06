// The `serve` command: grade, mood, alcohol, payment and tip, free drink (GDD sections 7 and 8.2).
// Task 0104 implements this file. It uses grading.ts and customers.ts.

import type { GameEvent } from './contracts/events.ts';
import type { GameState, StepContext } from './contracts/types.ts';
import { reject } from './emit.ts';

export function serve(state: GameState, _customerId: number, _comp: boolean, _ctx: StepContext, events: GameEvent[]): void {
  reject(state, events, 'serve', 'not_implemented');
}
