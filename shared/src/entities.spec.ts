import { expect, test } from 'vitest'
import { manifestFileName } from './entities.js'

test('the default language keeps the first name of the manifest, the others carry theirs', () => {
  expect(manifestFileName('en')).toBe('manifest.webmanifest')
  expect(manifestFileName('fr')).toBe('manifest.fr.webmanifest')
})
