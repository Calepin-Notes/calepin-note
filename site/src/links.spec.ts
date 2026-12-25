import { expect, test } from 'vitest'
import { siteLinks, sitePath } from './links'

const brand = {
  appDomain: 'app.example.com',
  repository: 'owner/repo',
  desktopDownloadName: 'App-macOS.dmg',
} as const

test('opens the web app on its own domain', () => {
  expect(siteLinks(brand, 'en').app).toBe('https://app.example.com/')
})

test('downloads the disk image of the latest release under its fixed name', () => {
  expect(siteLinks(brand, 'en').download).toBe('https://github.com/owner/repo/releases/latest/download/App-macOS.dmg')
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
