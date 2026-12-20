import { fileURLToPath } from 'node:url'
import { defineConfig } from 'astro/config'
import tailwindcss from '@tailwindcss/vite'
import { brand } from '@calepin/shared/brand'
import { brandThemePlugin } from './build/brand_theme'

const brandCss = fileURLToPath(new URL('./src/styles/brand.generated.css', import.meta.url))

// Static marketing site of the brand domain (issue #252), served by Caddy.
export default defineConfig({
  site: `https://${brand.domain}`,
  output: 'static',
  i18n: {
    locales: ['fr', 'en'],
    defaultLocale: 'fr',
    routing: { prefixDefaultLocale: false },
  },
  // One stylesheet file, no inline style: Caddy's Content-Security-Policy allows 'self' only.
  build: { inlineStylesheets: 'never' },
  vite: {
    plugins: [brandThemePlugin(brandCss), tailwindcss()],
    // Never a `data:` URL (small fonts, icons): the CSP allows files of the site only.
    build: { assetsInlineLimit: 0 },
  },
})
