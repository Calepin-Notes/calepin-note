import { beforeEach, expect, test, vi } from 'vitest'
import { LOCALE_STORAGE_KEY } from '@/helpers/locale'

/** Loads the module again, as a page load does. */
async function openApp() {
  vi.resetModules()
  return import('./index')
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.lang = ''
})

test('opens in English in a French browser', async () => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR', 'fr'])

  const { i18n } = await openApp()

  expect(i18n.global.locale.value).toBe('en')
  expect(document.documentElement.lang).toBe('en')
})

test('opens again in the language chosen on the device', async () => {
  const first = await openApp()
  first.setLocale('fr')
  document.documentElement.lang = ''

  const { i18n } = await openApp()

  expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('fr')
  expect(i18n.global.locale.value).toBe('fr')
  expect(document.documentElement.lang).toBe('fr')
})
