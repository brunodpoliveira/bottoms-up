import { describe, expect, it } from 'vitest';
import { FRAME_SAMPLES, parseShellOptions, recordFrame, type ShellHook } from '../src/shell/hook.ts';

describe('shell URL options', () => {
  it('has safe defaults', () => {
    expect(parseShellOptions('')).toEqual({ seed: null, bot: false, skip: 0, pause: false, book: false, units: null });
  });

  it('reads every option', () => {
    expect(parseShellOptions('?seed=7&bot=1&skip=600&pause=1&book=1&units=oz'))
      .toEqual({ seed: 7, bot: true, skip: 600, pause: true, book: true, units: 'oz' });
  });

  it('ignores bad values', () => {
    expect(parseShellOptions('?seed=-3&skip=1.5&units=cl&bot=yes')).toEqual(parseShellOptions(''));
  });
});

describe('shell hook', () => {
  it('keeps the last FRAME_SAMPLES frame times', () => {
    const hook: ShellHook = { ready: false, tick: 0, phase: 'loading', frameMs: [], errors: [] };
    for (let i = 0; i < FRAME_SAMPLES + 5; i++) recordFrame(hook, i);
    expect(hook.frameMs.length).toBe(FRAME_SAMPLES);
    expect(hook.frameMs[0]).toBe(5);
  });
});
