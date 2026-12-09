/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { brandPlugin } from './build/brand_plugin.ts'
import { pwaOptions } from './build/pwa_config.ts'

const brandCss = fileURLToPath(new URL('./src/styles/brand.generated.css', import.meta.url))

export default defineConfig({
  plugins: [brandPlugin(brandCss), vue(), tailwindcss(), VitePWA(pwaOptions())],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: process.env.VITE_HOST ?? 'localhost',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3333', changeOrigin: false },
      // Real-time signals (SSE, Transmit).
      '/__transmit': { target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3333', changeOrigin: false },
    },
  },
  /**
   * `vite preview` serves the production build (service worker included)
   * for the offline end-to-end tests; it inherits `server.proxy` for /api.
   */
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    /**
     * Production: AdonisJS serves the SPA from server/public.
     */
    outDir: fileURLToPath(new URL('../server/public', import.meta.url)),
    emptyOutDir: true,
  },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.spec.ts', 'build/**/*.spec.ts'],
  },
})
