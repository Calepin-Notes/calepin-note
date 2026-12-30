// @vitest-environment node
import { expect, test, vi } from 'vitest'
import { brand } from '@calepin/shared/brand'
import { localizedManifestsPlugin } from './manifest_plugin'

test('writes the French manifest, and leaves the default one to vite-plugin-pwa', () => {
  const emitFile = vi.fn()
  const { generateBundle } = localizedManifestsPlugin()

  ;(generateBundle as () => void).call({ emitFile } as never)

  expect(emitFile).toHaveBeenCalledOnce()
  const file = emitFile.mock.calls[0]?.[0] as { fileName: string; source: string }
  expect(file.fileName).toBe('manifest.fr.webmanifest')
  expect(JSON.parse(file.source)).toMatchObject({ lang: 'fr', description: brand.tagline.fr, id: '/' })
})
