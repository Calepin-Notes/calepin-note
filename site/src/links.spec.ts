import { expect, test } from 'vitest'
import { siteLinks, sitePath, visitPath } from './links'

const brand = {
  appDomain: 'app.example.com',
  repository: 'owner/repo',
  desktopDownloadName: 'App-macOS.dmg',
} as const

test('opens the web app on its own domain', () => {
  expect(siteLinks(brand).app).toBe('https://app.example.com')
})

test('downloads the disk image of the latest release under its fixed name', () => {
  expect(siteLinks(brand).download).toBe('https://github.com/owner/repo/releases/latest/download/App-macOS.dmg')
})

test('links the legal pages served by the app', () => {
  expect(siteLinks(brand).legal('privacy')).toBe('https://app.example.com/legal/privacy')
})

test('puts French pages at the root and English ones under /en/', () => {
  expect(sitePath('fr', 'home')).toBe('/')
  expect(sitePath('fr', 'agents')).toBe('/agents/')
  expect(sitePath('en', 'home')).toBe('/en/')
  expect(sitePath('en', 'agents')).toBe('/en/agents/')
})

test('keeps a visitor on the French home page, which redirects browsers without French', () => {
  expect(visitPath('fr', 'home')).toBe('/?lang=fr')
  expect(visitPath('fr', 'agents')).toBe('/agents/')
  expect(visitPath('en', 'home')).toBe('/en/')
})
