import { defineConfig } from 'vitest/config'

// Unit tests for the plain TypeScript modules, and integration tests that run
// the Engine on the real WASM module (loaded in vitest.setup.ts; build it
// first with `just build-wasm`). Kept apart from vite.config.ts so the Vite
// WASM plugins stay out of tests.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
  },
})
