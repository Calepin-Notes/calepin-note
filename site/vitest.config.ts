import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['src/**/*.spec.ts', 'build/**/*.spec.ts', 'scripts/**/*.spec.ts'] },
})
