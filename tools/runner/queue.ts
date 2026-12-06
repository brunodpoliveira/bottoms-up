// Pure queue logic for the overnight runner: task files, picking, path overlap,
// day and night windows, token usage. tools/runner/run-next.ts does the side effects.

import { matchesGlob } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

export const QUEUE_STATES = ['todo', 'doing', 'done', 'failed'] as const;
export type QueueState = (typeof QUEUE_STATES)[number];

export interface TaskMeta {
  id: string;
  title: string;
  owns: string[];
  depends: string[];
  timeout_min: number;
  proof: string[];
  requeued?: number;
}

export interface Task {
  readonly file: string;
  readonly meta: TaskMeta;
  readonly body: string;
  /** The text under "## Open questions", without the template hint. Empty when there is none. */
  readonly openQuestions: string;
}

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/;

export function parseTask(file: string, text: string): Task {
  const m = FRONTMATTER.exec(text.replace(/\r\n/g, '\n'));
  if (!m) throw new Error(`${file}: no YAML frontmatter`);
  const raw = (parseYaml(m[1] ?? '') ?? {}) as Record<string, unknown>;
  const list = (key: string): string[] => {
    const v = raw[key];
    if (v === undefined || v === null) return [];
    // YAML reads `- true` or `- 42` as a boolean or a number. A command or a path is always text.
    if (!Array.isArray(v) || v.some((x) => !['string', 'number', 'boolean'].includes(typeof x))) {
      throw new Error(`${file}: "${key}" must be a list of strings`);
    }
    return v.map(String);
  };
  const id = raw.id;
  if (typeof id !== 'string' || !/^\d{4}-[a-z0-9-]+$/.test(id)) throw new Error(`${file}: "id" must look like 0012-short-slug`);
  if (typeof raw.title !== 'string' || raw.title.length === 0) throw new Error(`${file}: "title" is missing`);
  const timeout = raw.timeout_min ?? 75;
  if (typeof timeout !== 'number' || !Number.isInteger(timeout) || timeout < 5 || timeout > 240) {
    throw new Error(`${file}: "timeout_min" must be an integer from 5 to 240`);
  }
  const owns = list('owns');
  if (owns.length === 0) throw new Error(`${file}: "owns" must name at least one path`);
  const proof = list('proof');
  if (proof.length === 0) throw new Error(`${file}: "proof" must name at least one command`);
  const meta: TaskMeta = { id, title: raw.title, owns, depends: list('depends'), timeout_min: timeout, proof };
  if (typeof raw.requeued === 'number') meta.requeued = raw.requeued;
  const body = m[2] ?? '';
  return { file, meta, body, openQuestions: openQuestionsOf(body) };
}

export function serializeTask(meta: TaskMeta, body: string): string {
  return `---\n${stringifyYaml(meta, { lineWidth: 0 }).trimEnd()}\n---\n${body}`;
}

function openQuestionsOf(body: string): string {
  const m = /^## Open questions[^\n]*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(body);
  if (!m) return '';
  return (m[1] ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^-?\s*Leave empty if none\b/i.test(l))
    .join('\n');
}

/** The fixed part of a glob, before its first wildcard. */
function staticPrefix(glob: string): string {
  const i = glob.search(/[*?[{]/);
  return i < 0 ? glob : glob.slice(0, i);
}

/** True when two path globs can match the same file. Conservative: may say yes when they do not overlap. */
export function globsOverlap(a: string, b: string): boolean {
  const pa = staticPrefix(a);
  const pb = staticPrefix(b);
  if (pa === a && pb === b) return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
  if (pa === a) return matchesGlob(a, b) || a.startsWith(pb);
  if (pb === b) return matchesGlob(b, a) || b.startsWith(pa);
  return pa.startsWith(pb) || pb.startsWith(pa);
}

export function tasksOverlap(a: TaskMeta, b: TaskMeta): boolean {
  return a.owns.some((ga) => b.owns.some((gb) => globsOverlap(ga, gb)));
}

/** True when the path is inside one of the owned globs (a plain path also owns its subfolders). */
export function pathOwned(path: string, owns: readonly string[]): boolean {
  return owns.some((g) => matchesGlob(path, g) || path === g || path.startsWith(`${g.replace(/\/$/, '')}/`));
}

/**
 * The oldest task in todo/ whose `depends` are all done and whose paths do not overlap
 * a task in doing/. Tasks with open questions are never picked.
 */
export function pickTask(todo: readonly Task[], doing: readonly Task[], doneIds: ReadonlySet<string>): Task | undefined {
  return [...todo]
    .sort((x, y) => x.meta.id.localeCompare(y.meta.id))
    .find((t) => t.openQuestions === ''
      && t.meta.depends.every((d) => doneIds.has(d))
      && doing.every((d) => !tasksOverlap(t.meta, d.meta)));
}

// --- Day and night ---------------------------------------------------------

export const NIGHT_START_HOUR = 23;
export const NIGHT_END_HOUR = 7;

export function isNight(now: Date): boolean {
  const h = now.getHours();
  return h >= NIGHT_START_HOUR || h < NIGHT_END_HOUR;
}

/** The start of the current window: 07:00 for the day window, 23:00 for the night window. */
export function windowStart(now: Date): Date {
  const d = new Date(now);
  d.setMinutes(0, 0, 0);
  const h = now.getHours();
  if (h >= NIGHT_START_HOUR) d.setHours(NIGHT_START_HOUR);
  else if (h < NIGHT_END_HOUR) {
    d.setDate(d.getDate() - 1);
    d.setHours(NIGHT_START_HOUR);
  } else d.setHours(NIGHT_END_HOUR);
  return d;
}

export const RUNNER_LIMITS = {
  day: { slots: 1, minFreeRamGb: 6 },
  night: { slots: 2, minFreeRamGb: 3 },
  minFreeDiskGb: 10,
  /** Bruno, round 4: 20 M tokens a night. The day window uses the same cap (decided by agent). */
  tokenCapPerWindow: 20_000_000,
} as const;

// --- Token usage -----------------------------------------------------------

interface ModelUsage {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadInputTokens?: number;
  cacheCreationInputTokens?: number;
}

/** All tokens of one `claude -p --output-format json` result: input, output and both cache kinds. */
export function tokensOfResult(result: unknown): number {
  if (typeof result !== 'object' || result === null) return 0;
  const r = result as { modelUsage?: Record<string, ModelUsage>; usage?: Record<string, unknown> };
  if (r.modelUsage && Object.keys(r.modelUsage).length > 0) {
    return Object.values(r.modelUsage).reduce((sum, u) => sum
      + (u.inputTokens ?? 0) + (u.outputTokens ?? 0) + (u.cacheReadInputTokens ?? 0) + (u.cacheCreationInputTokens ?? 0), 0);
  }
  const u = r.usage ?? {};
  const n = (k: string): number => (typeof u[k] === 'number' ? (u[k] as number) : 0);
  return n('input_tokens') + n('output_tokens') + n('cache_read_input_tokens') + n('cache_creation_input_tokens');
}

export interface LedgerLine {
  time: string;
  taskId: string;
  role: 'builder' | 'critic';
  tokens: number;
}

export function tokensSince(lines: readonly LedgerLine[], since: Date): number {
  return lines.filter((l) => new Date(l.time) >= since).reduce((s, l) => s + l.tokens, 0);
}

// --- Reports ---------------------------------------------------------------

/** The value of a `KEY:` line in the report block of CLAUDE.md. */
export function reportField(text: string, key: string): string | undefined {
  const m = new RegExp(`^\\s*${key}:\\s*(.*)$`, 'm').exec(text);
  return m?.[1]?.trim();
}

export function criticVerdict(text: string): { pass: boolean; reason: string } {
  const m = /VERDICT:\s*(PASS|FAIL)\b[\s:-]*(.*)$/m.exec(text);
  if (!m) return { pass: false, reason: 'the critic gave no VERDICT line' };
  return { pass: m[1] === 'PASS', reason: (m[2] ?? '').trim() };
}
