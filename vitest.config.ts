import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    pool: 'threads',
    maxWorkers: 2,
    // Other jobs on this PC (Unity, renders) can make a 1 s test take 10 s. 5 s, the default, is too short.
    testTimeout: 30_000,
  },
});
