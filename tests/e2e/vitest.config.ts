import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/tests/**/*.e2e.test.ts'],
    fileParallelism: false,
    sequence: {
      concurrent: false,
    },
    testTimeout: 120000,
    hookTimeout: 120000,
    reporters: ['verbose'],
  },
});
