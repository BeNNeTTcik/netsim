import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

const engine = fileURLToPath(new URL('./packages/engine/src', import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@netsim\/engine\/scenarios$/, replacement: `${engine}/scenarios/index.ts` },
      { find: /^@netsim\/engine\/(.*)$/, replacement: `${engine}/$1.ts` },
    ],
  },
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.{ts,tsx}'],
    environment: 'node',
    setupFiles: ['packages/engine/tests/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/engine/src/**'],
      reporter: ['text-summary', 'html'],
    },
  },
});
