import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 600_000,
    env: { PROPERTY_RUNS: '25' },
    exclude: ['**/node_modules/**', '**/dist/**', 'tests/e2e/**']
  }
})
