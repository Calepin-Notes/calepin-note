import { afterEach, expect, test, vi } from 'vitest'
import { brand } from '@calepin/shared/brand'
import { DESKTOP_DEV_SERVER, isDesktop, isNativeApp, serverOrigin } from './server_url'

afterEach(() => {
  vi.unstubAllEnvs()
})

test('is the web app by default, served by its own server', () => {
  expect(isDesktop()).toBe(false)
  expect(serverOrigin()).toBe(window.location.origin)
})

test('ignores the configured server on the web', () => {
  vi.stubEnv('VITE_SERVER_URL', 'https://elsewhere.test')

  expect(serverOrigin()).toBe(window.location.origin)
})

test('talks to the local server in a desktop development build', () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('DEV', true)

  expect(isDesktop()).toBe(true)
  expect(serverOrigin()).toBe(DESKTOP_DEV_SERVER)
})

test('talks to the app domain of the brand in a desktop build', () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('DEV', false)

  expect(serverOrigin()).toBe(`https://${brand.appDomain}`)
})

test('talks to the configured server in a desktop build, without a trailing slash', () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_SERVER_URL', ' https://notes.example.test/ ')

  expect(serverOrigin()).toBe('https://notes.example.test')
})

test('falls back to the default when the configured server is blank', () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_SERVER_URL', '  ')

  expect(serverOrigin()).toBe(`https://${brand.appDomain}`)
})

test('the phone app is a native app without what a computer has', () => {
  vi.stubEnv('MODE', 'mobile')
  vi.stubEnv('DEV', false)

  expect(isNativeApp()).toBe(true)
  expect(isDesktop()).toBe(false)
  expect(serverOrigin()).toBe(`https://${brand.appDomain}`)
})

test('the desktop app is a native app, the web app is not', () => {
  expect(isNativeApp()).toBe(false)
  vi.stubEnv('MODE', 'desktop')
  expect(isNativeApp()).toBe(true)
})
