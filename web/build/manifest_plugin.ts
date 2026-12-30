import type { Plugin } from 'vite'
import { defaultLocale, locales, manifestFileName } from '@calepin/shared'
import { pwaManifest } from './pwa_config.ts'

/**
 * Writes the web app manifest of every other language next to the default
 * one, which vite-plugin-pwa writes and links in index.html (issue #25).
 */
export function localizedManifestsPlugin(): Plugin {
  return {
    name: 'calepin-localized-manifests',
    apply: 'build',
    generateBundle() {
      for (const locale of locales) {
        if (locale === defaultLocale) continue
        this.emitFile({
          type: 'asset',
          fileName: manifestFileName(locale),
          source: JSON.stringify(pwaManifest(locale)),
        })
      }
    },
  }
}
