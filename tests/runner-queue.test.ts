import { describe, expect, it } from 'vitest';
import {
  criticVerdict, globsOverlap, isNight, parseTask, pathOwned, pickTask, reportField, serializeTask,
  tokensOfResult, tokensSince, windowStart, type Task,
} from '../tools/runner/queue.ts';

function task(id: string, extra: { owns?: string[]; depends?: string[]; questions?: string } = {}): Task {
  const text = `---
id: ${id}
title: Task ${id}
owns: [${(extra.owns ?? [`src/${id}/**`]).join(', ')}]
depends: [${(extra.depends ?? []).join(', ')}]
timeout_min: 30
proof:
  - pnpm verify
---

## Goal

Do it.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.
${extra.questions ?? ''}
`;
  return parseTask(`${id}.md`, text);
}

describe('parseTask', () => {
  it('reads the frontmatter of the template', () => {
    const t = task('0001-a', { depends: ['0000-x'] });
    expect(t.meta).toEqual({
      id: '0001-a', title: 'Task 0001-a', owns: ['src/0001-a/**'], depends: ['0000-x'], timeout_min: 30, proof: ['pnpm verify'],
    });
    expect(t.openQuestions).toBe('');
  });

  it('finds an open question below the template hint', () => {
    expect(task('0002-b', { questions: '- Which glass for the martini?' }).openQuestions).toBe('- Which glass for the martini?');
  });

  it('reads a proof command that YAML sees as a boolean as text', () => {
    expect(parseTask('x.md', '---\nid: 0001-a\ntitle: t\nowns: [a]\nproof:\n  - true\n---\n').meta.proof).toEqual(['true']);
  });

  it('refuses a task with no owns, no proof or a bad id', () => {
    expect(() => parseTask('x.md', '---\nid: 0001-a\ntitle: t\nproof: [a]\n---\n')).toThrow(/owns/);
    expect(() => parseTask('x.md', '---\nid: 0001-a\ntitle: t\nowns: [a]\n---\n')).toThrow(/proof/);
    expect(() => parseTask('x.md', '---\nid: Task1\ntitle: t\nowns: [a]\nproof: [a]\n---\n')).toThrow(/id/);
    expect(() => parseTask('x.md', 'no frontmatter')).toThrow(/frontmatter/);
  });

  it('keeps the body when it writes the task back', () => {
    const t = task('0003-c');
    const again = parseTask(t.file, serializeTask({ ...t.meta, requeued: 1 }, t.body));
    expect(again.meta.requeued).toBe(1);
    expect(again.body).toBe(t.body);
  });
});

describe('path overlap', () => {
  it.each([
    ['src/core/**', 'src/core/pour.ts', true],
    ['src/core/**', 'src/shell/**', false],
    ['src/core/**', 'src/**', true],
    ['content/recipes.json', 'content/glasses.json', false],
    ['content/*.json', 'content/glasses.json', true],
    ['docs', 'docs/GDD.md', true],
    ['tests/core-*.test.ts', 'tests/shell.test.ts', false],
  ])('%s and %s overlap: %s', (a, b, expected) => {
    expect(globsOverlap(a, b)).toBe(expected);
    expect(globsOverlap(b, a)).toBe(expected);
  });

  it('checks that a changed path is owned', () => {
    expect(pathOwned('src/core/pour.ts', ['src/core/**'])).toBe(true);
    expect(pathOwned('notes/a/b.md', ['notes'])).toBe(true);
    expect(pathOwned('src/shell/x.ts', ['src/core/**', 'tests/core.test.ts'])).toBe(false);
  });
});

describe('pickTask', () => {
  it('picks the oldest ready task', () => {
    expect(pickTask([task('0002-b'), task('0001-a')], [], new Set())?.meta.id).toBe('0001-a');
  });

  it('waits for the depends', () => {
    const b = task('0002-b', { depends: ['0001-a'] });
    expect(pickTask([b], [], new Set())).toBeUndefined();
    expect(pickTask([b], [], new Set(['0001-a']))?.meta.id).toBe('0002-b');
  });

  it('skips a task whose paths overlap a running task', () => {
    const running = task('0001-a', { owns: ['src/core/**'] });
    const clash = task('0002-b', { owns: ['src/core/pour.ts'] });
    const free = task('0003-c', { owns: ['src/shell/**'] });
    expect(pickTask([clash, free], [running], new Set())?.meta.id).toBe('0003-c');
  });

  it('never picks a task with an open question', () => {
    expect(pickTask([task('0001-a', { questions: '- Oz or ml?' })], [], new Set())).toBeUndefined();
  });
});

describe('windows', () => {
  it('knows day and night', () => {
    expect(isNight(new Date(2026, 11, 6, 23, 30))).toBe(true);
    expect(isNight(new Date(2026, 11, 7, 6, 59))).toBe(true);
    expect(isNight(new Date(2026, 11, 7, 7, 0))).toBe(false);
  });

  it('starts the night window at 23:00 of the evening before', () => {
    expect(windowStart(new Date(2026, 11, 7, 3, 10))).toEqual(new Date(2026, 11, 6, 23, 0));
    expect(windowStart(new Date(2026, 11, 6, 23, 59))).toEqual(new Date(2026, 11, 6, 23, 0));
    expect(windowStart(new Date(2026, 11, 7, 15, 0))).toEqual(new Date(2026, 11, 7, 7, 0));
  });
});

describe('tokens and reports', () => {
  it('adds all token kinds from modelUsage', () => {
    const r = { modelUsage: { a: { inputTokens: 1, outputTokens: 2, cacheReadInputTokens: 3, cacheCreationInputTokens: 4 }, b: { inputTokens: 10 } } };
    expect(tokensOfResult(r)).toBe(20);
  });

  it('falls back to usage', () => {
    expect(tokensOfResult({ usage: { input_tokens: 2, output_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 7 } })).toBe(114);
    expect(tokensOfResult(null)).toBe(0);
  });

  it('counts the ledger from the window start only', () => {
    const lines = [
      { time: '2026-12-06T22:00:00', taskId: 'a', role: 'builder' as const, tokens: 5 },
      { time: '2026-12-06T23:30:00', taskId: 'b', role: 'builder' as const, tokens: 7 },
    ];
    expect(tokensSince(lines, new Date(2026, 11, 6, 23, 0))).toBe(7);
  });

  it('reads the report block and the critic verdict', () => {
    const text = 'blah\nSTATUS: question\nQUESTIONS: Oz or ml?\n';
    expect(reportField(text, 'STATUS')).toBe('question');
    expect(reportField(text, 'QUESTIONS')).toBe('Oz or ml?');
    expect(criticVerdict('ok\nVERDICT: PASS')).toEqual({ pass: true, reason: '' });
    expect(criticVerdict('VERDICT: FAIL - no tests for the new rule')).toEqual({ pass: false, reason: 'no tests for the new rule' });
    expect(criticVerdict('I think it is fine').pass).toBe(false);
  });
});
