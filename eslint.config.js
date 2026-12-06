// Lint rules, with the import directions of docs/CONTRACT.md, section 2:
//   shell -> core, content, drivers | drivers -> core, content, the pure shell modules | tools -> everything
//   core -> content (types only) | content -> nothing
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const NODE_BUILTINS = ['node:*', 'fs', 'fs/*', 'path', 'os', 'child_process', 'worker_threads', 'http', 'https', 'net'];
const group = (names, message) => ({ group: names, message });

const CORE_GLOBALS = ['window', 'document', 'navigator', 'performance', 'localStorage', 'sessionStorage', 'fetch',
  'XMLHttpRequest', 'WebSocket', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'process', 'Date',
].map((name) => ({ name, message: 'The core has no DOM, no clock, no network and no process access (CLAUDE.md, rule 1).' }));

/** Shell modules with no DOM. The real-input driver (M4) plays through them. */
const PURE_SHELL = ['layout.ts', 'input.ts', 'book.ts', 'units.ts', 'text.ts', 'hook.ts'];
const PURE_GLOBALS = ['window', 'document', 'navigator', 'performance', 'localStorage', 'sessionStorage', 'fetch',
  'requestAnimationFrame', 'setTimeout', 'setInterval', 'Date',
].map((name) => ({ name, message: 'A pure shell module has no DOM and no clock. The drivers run it headless.' }));

export default tseslint.config(
  { ignores: ['node_modules/', 'dist/', 'runs/', 'tests/fixtures/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2023, sourceType: 'module' },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['tools/**/*.{js,mjs}', '*.{js,mjs}'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', Buffer: 'readonly' } },
  },
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': 'off',
      '@typescript-eslint/no-restricted-imports': ['error', {
        patterns: [
          group(['**/shell', '**/shell/**'], 'The core never imports the shell.'),
          group(['**/drivers', '**/drivers/**'], 'The core never imports the drivers.'),
          group(['**/tools/**', '**/tests/**'], 'The core never imports tools or tests.'),
          group(NODE_BUILTINS, 'The core has no file system, network or process access.'),
          { group: ['**/content', '**/content/**'], allowTypeImports: true, message: 'The core imports content types only.' },
        ],
      }],
      'no-restricted-globals': ['error', ...CORE_GLOBALS],
      'no-restricted-properties': ['error',
        { object: 'Math', property: 'random', message: 'Use the seeded generator in src/core/rng.ts.' },
      ],
    },
  },
  {
    files: ['src/content/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          group(['**/core', '**/core/**', '**/shell', '**/shell/**', '**/drivers', '**/drivers/**', '**/tools/**'],
            'Content imports nothing from the other modules.'),
          group(NODE_BUILTINS, 'Content is pure. tools/content.ts reads the files.'),
        ],
      }],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Content is pure data.' }],
    },
  },
  {
    files: ['src/shell/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          group(['**/tools/**', '**/tests/**'], 'The shell imports only core, content and drivers.'),
          group(NODE_BUILTINS, 'The shell runs in the browser.'),
        ],
      }],
    },
  },
  {
    files: PURE_SHELL.map((f) => `src/shell/${f}`),
    rules: {
      'no-restricted-globals': ['error', ...PURE_GLOBALS],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Pure shell modules are deterministic.' }],
    },
  },
  {
    files: ['src/drivers/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          // No bare '**/shell' here: gitignore rules cannot re-include a file under an excluded folder.
          group(['**/shell/**', ...PURE_SHELL.map((f) => `!**/shell/${f}`), '**/tools/**', '**/tests/**'],
            'Drivers import only core, content and the pure shell modules (docs/CONTRACT.md, section 2).'),
          group(NODE_BUILTINS, 'Drivers run headless and pure.'),
        ],
      }],
      'no-restricted-properties': ['error',
        { object: 'Math', property: 'random', message: 'Drivers use the seeded generator from the core.' },
      ],
    },
  },
);
