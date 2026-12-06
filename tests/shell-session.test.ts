import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DYNAMIC_KEYS } from '../src/shell/render.ts';
import { hashState } from '../src/core/index.ts';
import { findScenario, runScenario } from '../src/drivers/index.ts';
import { loadContent } from '../src/shell/content.ts';
import { advance, createSession, RECENT_TICKS } from '../src/shell/session.ts';
import { loadContext } from '../tools/content.ts';

const ctx = loadContext();

describe('the shell session', () => {
  it.each([1, 2, 3])('a bot session with skip 6000 has the hash of the shift scenario cut to 6000 ticks, seed %i', (seed) => {
    const shift = findScenario('shift');
    const run = runScenario({ ...shift, ticks: 6000 }, seed, { ctx });
    const session = createSession({ seed, bot: true, skip: 6000 }, ctx);
    expect(session.state.tick).toBe(6000);
    expect(hashState(session.state)).toBe(run.hash);
  });

  it('a session with no bot and no input has the hash of the idle driver for 600 ticks', () => {
    const idle = findScenario('idle');
    expect(idle.ticks).toBe(600);
    const run = runScenario(idle, 1, { ctx });
    const session = createSession({ seed: 1, bot: false, skip: 0 }, ctx);
    for (let i = 0; i < 600; i++) advance(session, []);
    expect(hashState(session.state)).toBe(run.hash);
  });

  it('a bot session ignores the mouse commands', () => {
    const a = createSession({ seed: 4, bot: true, skip: 300 }, ctx);
    const b = createSession({ seed: 4, bot: true, skip: 300 }, ctx);
    for (let i = 0; i < 300; i++) {
      advance(a, []);
      advance(b, [{ kind: 'dump' }, { kind: 'place_glass', glassId: 'pint' }]);
    }
    expect(hashState(b.state)).toBe(hashState(a.state));
  });

  it('applies the commands of a player session', () => {
    const s = createSession({ seed: 1, bot: false, skip: 0 }, ctx);
    const glassId = ctx.content.glasses[0]!.id;
    const events = advance(s, [{ kind: 'place_glass', glassId }]);
    expect(events.map((e) => e.name)).toContain('glass_placed');
    expect(s.state.station.glassId).toBe(glassId);
  });

  it('keeps only the events of the last 600 ticks', () => {
    const s = createSession({ seed: 2, bot: true, skip: 5000 }, ctx);
    expect(s.recent.length).toBeGreaterThan(0);
    for (const e of s.recent) expect(e.time).toBeGreaterThanOrEqual(s.state.tick - RECENT_TICKS);
    const run = runScenario({ ...findScenario('shift'), ticks: 5000 }, 2, { ctx });
    const inWindow = run.events.filter((e) => e.name !== 'run_started' && e.name !== 'run_finished' && e.time >= 5000 - RECENT_TICKS);
    expect(s.recent).toEqual(inWindow);
  });

  it('never changes the state that it had before a step', () => {
    const s = createSession({ seed: 3, bot: true, skip: 1000 }, ctx);
    const before = s.state;
    const hash = hashState(before);
    advance(s, []);
    expect(hashState(before)).toBe(hash);
    expect(s.state).not.toBe(before);
  });
});

describe('the shell text', () => {
  it('holds each key that render.ts makes from a group and an id', () => {
    const en = ctx.content.strings.en ?? {};
    const keys = Object.entries(DYNAMIC_KEYS).flatMap(([group, ids]) => ids.map((id) => `${group}.${id}`));
    expect(keys.filter((k) => !(k in en))).toEqual([]);
  });

  it('holds a hint for each reason of a rejected command, except not_pouring', () => {
    const en = ctx.content.strings.en ?? {};
    const reasons = new Set<string>();
    for (const file of readdirSync('src/core').filter((f) => f.endsWith('.ts'))) {
      const src = readFileSync(join('src/core', file), 'utf8');
      for (const m of src.matchAll(/reject\([^)]*'([a-z_]+)'\)/g)) reasons.add(m[1]!);
    }
    expect(reasons.size).toBeGreaterThan(5);
    const missing = [...reasons].filter((r) => r !== 'not_pouring' && !r.startsWith('unknown_') && r !== 'bad_spot' && !(`hint.${r}` in en));
    expect(missing).toEqual([]);
    expect(en['hint.rejected']).toBeDefined();
  });
});

describe('the shell content', () => {
  it('loads the content with the JSON imports and the check is CLEAN', () => {
    const result = loadContent();
    expect(result.problems).toEqual([]);
    expect(result.bundle).toEqual(ctx.content);
  });
});
