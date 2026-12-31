import { expect, test } from 'vitest'
import { siteLinks, sitePath } from './links'

const brand = {
  appDomain: 'app.example.com',
  downloadsRepository: 'owner/repo',
  desktopDownloads: { macos: 'App.dmg', macosIntel: 'App-Intel.dmg', windows: 'App.exe', appImage: 'App.AppImage', deb: 'App.deb' },
} as const

test('opens the web app on its own domain', () => {
  expect(siteLinks(brand, 'en').app).toBe('https://app.example.com/')
})

test('downloads the installers of the latest release under their fixed names', () => {
  const latest = 'https://github.com/owner/repo/releases/latest/download'

  expect(siteLinks(brand, 'en').downloads).toEqual({
    macos: `${latest}/App.dmg`,
    macosIntel: `${latest}/App-Intel.dmg`,
    windows: `${latest}/App.exe`,
    appImage: `${latest}/App.AppImage`,
    deb: `${latest}/App.deb`,
  })
})

test('lists the releases of the downloads repository', () => {
  expect(siteLinks(brand, 'en').releases).toBe('https://github.com/owner/repo/releases')
})

test('links the legal pages served by the app', () => {
  expect(siteLinks(brand, 'en').legal('privacy')).toBe('https://app.example.com/legal/privacy')
})

test('opens the app in French from the French pages', () => {
  const links = siteLinks(brand, 'fr')

  expect(links.app).toBe('https://app.example.com/?lang=fr')
  expect(links.signUp).toBe('https://app.example.com/register?lang=fr')
  expect(links.legal('terms')).toBe('https://app.example.com/legal/terms?lang=fr')
})

test('says nothing about the language from the English pages', () => {
  expect(siteLinks(brand, 'en').signUp).toBe('https://app.example.com/register')
})

test('puts English pages at the root and French ones under /fr/', () => {
  expect(sitePath('en', 'home')).toBe('/')
  expect(sitePath('en', 'agents')).toBe('/agents/')
  expect(sitePath('fr', 'home')).toBe('/fr/')
  expect(sitePath('fr', 'agents')).toBe('/fr/agents/')
})
