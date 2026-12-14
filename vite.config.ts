import { svelte } from '@sveltejs/vite-plugin-svelte'
import { svelteTesting } from '@testing-library/svelte/vite'
import { defineConfig } from 'vitest/config'
import { buildShaPlugin } from './scripts/build-sha.ts'

// https://vite.dev/config/
export default defineConfig({
  base: '/dough-calculator/',
  // buildShaPlugin: <meta name="build-sha"> in index.html (scripts/build-sha.ts).
  plugins: [svelte(), svelteTesting(), buildShaPlugin()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    exclude: ['e2e/**', 'e2e-live/**', 'node_modules/**', 'dist/**'],
    // The JSON results feed scripts/verification-report.mjs (npm run verify).
    reporters: ['default', 'json'],
    outputFile: { json: 'test-results/vitest.json' },
  },
})
