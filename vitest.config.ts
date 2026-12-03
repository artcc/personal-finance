import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    alias: {
      '@personal-finance/api-client': resolve(__dirname, 'packages/api-client/src/index.ts'),
    },
    environment: 'node',
    include: ['apps/api/test/**/*.test.ts', 'apps/web/test/**/*.test.ts'],
    restoreMocks: true,
    testTimeout: 10_000,
    hookTimeout: 15_000,
    fileParallelism: false,
  },
});
