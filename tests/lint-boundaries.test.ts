// Proves that lint enforces the import directions and the core purity rules.
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ cwd: process.cwd() });

async function ruleIds(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => m.ruleId ?? `fatal: ${m.message}`);
}

describe('import directions', () => {
  it('the core cannot import the shell', async () => {
    expect(await ruleIds('src/core/bad.ts', "import { x } from '../shell/index.ts';\nexport const y = x;\n"))
      .toContain('@typescript-eslint/no-restricted-imports');
  });

  it('the core cannot import the drivers', async () => {
    expect(await ruleIds('src/core/bad.ts', "import { idleDriver } from '../drivers/index.ts';\nexport const y = idleDriver;\n"))
      .toContain('@typescript-eslint/no-restricted-imports');
  });

  it('the core cannot import node:fs', async () => {
    expect(await ruleIds('src/core/bad.ts', "import { readFileSync } from 'node:fs';\nexport const y = readFileSync;\n"))
      .toContain('@typescript-eslint/no-restricted-imports');
  });

  it('the core may import content types, but not content values', async () => {
    expect(await ruleIds('src/core/ok.ts', "import type { Recipe } from '../content/schema.ts';\nexport type R = Recipe;\n"))
      .toEqual([]);
    expect(await ruleIds('src/core/bad.ts', "import { RecipeSchema } from '../content/schema.ts';\nexport const y = RecipeSchema;\n"))
      .toContain('@typescript-eslint/no-restricted-imports');
  });

  it('content cannot import the core', async () => {
    expect(await ruleIds('src/content/bad.ts', "import { step } from '../core/index.ts';\nexport const y = step;\n"))
      .toContain('no-restricted-imports');
  });

  it('the shell may import the drivers (the bot mode, M3)', async () => {
    expect(await ruleIds('src/shell/ok.ts', "import { bartenderDriver } from '../drivers/index.ts';\nexport const y = bartenderDriver;\n"))
      .toEqual([]);
  });

  it('the shell cannot import tools or node built-ins', async () => {
    expect(await ruleIds('src/shell/bad.ts', "import { main } from '../../tools/bu.ts';\nexport const y = main;\n"))
      .toContain('no-restricted-imports');
    expect(await ruleIds('src/shell/bad.ts', "import { readFileSync } from 'node:fs';\nexport const y = readFileSync;\n"))
      .toContain('no-restricted-imports');
  });

  it('the drivers may import the pure shell modules only (M4)', async () => {
    expect(await ruleIds('src/drivers/ok.ts', "import { handleInput } from '../shell/input.ts';\nexport const y = handleInput;\n"))
      .toEqual([]);
    expect(await ruleIds('src/drivers/bad.ts', "import { createSession } from '../shell/session.ts';\nexport const y = createSession;\n"))
      .toContain('no-restricted-imports');
  });

  it('a pure shell module cannot use the DOM or the clock', async () => {
    expect(await ruleIds('src/shell/input.ts', 'export const w = window.innerWidth;\n')).toContain('no-restricted-globals');
    expect(await ruleIds('src/shell/layout.ts', 'export const t = Date.now();\n')).toContain('no-restricted-globals');
  });

  it('the shell may import the core', async () => {
    expect(await ruleIds('src/shell/ok.ts', "import { step } from '../core/index.ts';\nexport const y = step;\n"))
      .toEqual([]);
  });
});

describe('core purity', () => {
  it('the core cannot use Math.random', async () => {
    expect(await ruleIds('src/core/bad.ts', 'export const r = Math.random();\n')).toContain('no-restricted-properties');
  });

  it('the core cannot read the clock', async () => {
    expect(await ruleIds('src/core/bad.ts', 'export const t = Date.now();\n')).toContain('no-restricted-globals');
    expect(await ruleIds('src/core/bad.ts', 'export const t = performance.now();\n')).toContain('no-restricted-globals');
  });

  it('the core cannot touch the DOM', async () => {
    expect(await ruleIds('src/core/bad.ts', 'export const c = document.createElement("canvas");\n'))
      .toContain('no-restricted-globals');
  });
});
