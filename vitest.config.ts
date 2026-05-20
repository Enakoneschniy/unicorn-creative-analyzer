import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Two test environments share one config:
 * - Worker code in `src/**` runs in Node (native fetch / Response / Request).
 * - SPA code in `web/**` runs in happy-dom for React Testing Library.
 *
 * `projects` lets each pattern pick its own environment + plugins without
 * spawning a second config file.
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'worker',
          include: ['src/**/*.test.ts'],
          environment: 'node',
          globals: false,
        },
      },
      {
        plugins: [react()],
        test: {
          name: 'web',
          include: ['web/src/**/*.test.{ts,tsx}'],
          environment: 'happy-dom',
          globals: false,
          setupFiles: ['web/src/test-setup.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.ts', 'web/src/**/*.{ts,tsx}'],
      exclude: [
        '**/*.test.{ts,tsx}',
        'web/src/test-setup.ts',
        'web/src/main.tsx',
        'src/env.ts',
        'src/index.ts',
      ],
    },
  },
});
