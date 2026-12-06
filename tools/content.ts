// Reads content/*.json and runs the content check.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkContent, type ContentResult } from '../src/content/check.ts';
import { CONTENT_FILES, type ContentKind } from '../src/content/schema.ts';

export const CONTENT_DIR = 'content';

export function loadAndCheckContent(dir = CONTENT_DIR): ContentResult {
  const raw = {} as Record<ContentKind, unknown>;
  const problems: { file: string; message: string }[] = [];
  for (const kind of Object.keys(CONTENT_FILES) as ContentKind[]) {
    const file = `${kind}.json`;
    try {
      raw[kind] = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    } catch (err) {
      problems.push({ file, message: `cannot read or parse: ${(err as Error).message}` });
    }
  }
  if (problems.length > 0) return { bundle: null, problems };
  return checkContent(raw);
}
