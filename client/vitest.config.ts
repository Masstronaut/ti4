import { svelte } from '@sveltejs/vite-plugin-svelte'
import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [svelte()],
  resolve: {
    alias: {
      '$app/state': fileURLToPath(new URL('./tests/stubs/app-state.ts', import.meta.url)),
      '$app/navigation': fileURLToPath(
        new URL('./tests/stubs/app-navigation.ts', import.meta.url),
      ),
      '$service-worker': fileURLToPath(
        new URL('./tests/stubs/service-worker.ts', import.meta.url),
      ),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
})
