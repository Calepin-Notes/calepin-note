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
  window.history.replaceState(null, '', '/')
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

test('opens in the language of a link of the French site, and keeps it', async () => {
  window.history.replaceState(null, '', '/register?lang=fr')

  const { i18n } = await openApp()

  expect(i18n.global.locale.value).toBe('fr')
  expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('fr')
  expect(window.location.pathname + window.location.search).toBe('/register')
})

test('ignores an unknown language in the address', async () => {
  localStorage.setItem(LOCALE_STORAGE_KEY, 'fr')
  window.history.replaceState(null, '', '/?lang=de')

  const { i18n } = await openApp()

  expect(i18n.global.locale.value).toBe('fr')
  expect(window.location.search).toBe('')
})

test('the web app manifest follows the language, at the opening and when it changes', async () => {
  const link = document.createElement('link')
  link.rel = 'manifest'
  link.setAttribute('href', '/manifest.webmanifest')
  document.head.append(link)
  localStorage.setItem(LOCALE_STORAGE_KEY, 'fr')

  const { setLocale } = await openApp()
  expect(link.getAttribute('href')).toBe('/manifest.fr.webmanifest')
  setLocale('en')

  expect(link.getAttribute('href')).toBe('/manifest.webmanifest')
  link.remove()
})
