import { expect, test } from 'vitest'
import { siteLinks } from './links'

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
