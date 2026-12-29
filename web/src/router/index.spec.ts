import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { accountUser, signInAccount } from '@/test/account'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { writeCachedUser } from '@/helpers/cached_user'
import { router } from './index'

vi.mock('@/pages/shared/SharedNotePage.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/pages/legal/LegalPage.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/pages/auth/LoginPage.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/pages/app/HomePage.vue', () => ({ default: { template: '<router-view />' } }))
vi.mock('@/pages/app/WelcomePage.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/pages/app/SettingsPage.vue', () => ({ default: { template: '<div />' } }))

const slug = 'AAAAAAAAAAAAAAAAAAAAAA'

beforeEach(() => {
  setActivePinia(createPinia())
})

test('opens the public page of a shared note without loading the session', async () => {
  const load = vi.spyOn(useAuthStore(), 'load').mockResolvedValue()

  await router.push(`/s/${slug}`)

  expect(router.currentRoute.value.name).toBe('shared-note')
  expect(router.currentRoute.value.params.slug).toBe(slug)
  expect(load).not.toHaveBeenCalled()
})

test('the public page is neither guarded nor for guests only', () => {
  const { meta } = router.resolve(`/s/${slug}`)

  expect(meta.public).toBe(true)
  expect(meta.requiresAuth).toBeUndefined()
  expect(meta.guestOnly).toBeUndefined()
})

test('still sends a signed-out visitor of the app to the login page', async () => {
  const load = vi.spyOn(useAuthStore(), 'load').mockResolvedValue()

  await router.push('/settings/notes')

  expect(load).toHaveBeenCalled()
  expect(router.currentRoute.value.name).toBe('login')
  expect(router.currentRoute.value.query.redirect).toBe('/settings/notes')
})

test('opens a legal page signed out, without loading the session', async () => {
  const load = vi.spyOn(useAuthStore(), 'load').mockResolvedValue()

  await router.push('/legal/privacy')

  expect(router.currentRoute.value.name).toBe('legal')
  expect(router.currentRoute.value.params.page).toBe('privacy')
  expect(load).not.toHaveBeenCalled()
})

test('an unknown legal page stays on the legal route, for its not-found state', () => {
  const resolved = router.resolve('/legal/cookies')

  expect(resolved.name).toBe('legal')
  expect(resolved.meta.public).toBe(true)
})

test('opens a note window on the note of its path', () => {
  const resolved = router.resolve('/note-window/0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeee')

  expect(resolved.name).toBe('note-window')
  expect(resolved.params.id).toBe('0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeee')
  expect(resolved.meta.requiresAuth).toBe(true)
})

test('opens a note window without note, for a new one', () => {
  const resolved = router.resolve('/note-window')

  expect(resolved.name).toBe('note-window')
  expect(resolved.params.id).toBeFalsy()
})

test('sends a signed-out note window to the login page, back to its note after', async () => {
  vi.spyOn(useAuthStore(), 'load').mockResolvedValue()

  await router.push('/note-window/n1')

  expect(router.currentRoute.value.name).toBe('login')
  expect(router.currentRoute.value.query.redirect).toBe('/note-window/n1')
})

test('presents a note inside the signed-in layout', () => {
  const resolved = router.resolve('/present/0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeee?slide=2')

  expect(resolved.name).toBe('present')
  expect(resolved.params.id).toBe('0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeee')
  expect(resolved.query.slide).toBe('2')
  expect(resolved.meta.requiresAuth).toBe(true)
})

test('the bare settings address opens the account tab', async () => {
  await signInAccount()

  await router.push('/settings')

  expect(router.currentRoute.value.fullPath).toBe('/settings/account')
})

test('an old settings anchor opens the tab now holding its section', async () => {
  await signInAccount()

  await router.push('/settings#templates')

  expect(router.currentRoute.value.fullPath).toBe('/settings/notes#templates')
})

test('an unknown settings tab opens the account tab', async () => {
  await signInAccount()

  await router.push('/settings/billing')

  expect(router.currentRoute.value.fullPath).toBe('/settings/account')
})

test('the desktop-only advanced tab sends a web visitor to the account tab', async () => {
  await signInAccount()

  await router.push('/settings/advanced')

  expect(router.currentRoute.value.fullPath).toBe('/settings/account')
})

test('opens the app from the profile of the device while the server has not answered', async () => {
  localStorage.clear()
  writeCachedUser(localStorage, accountUser)
  vi.spyOn(authApi, 'me').mockReturnValue(new Promise(() => undefined))

  await router.push('/settings/notes')

  expect(router.currentRoute.value.fullPath).toBe('/settings/notes')
})

test('opens the theme step once the server says it is due', async () => {
  localStorage.clear()
  writeCachedUser(localStorage, { ...accountUser, emailVerified: false, themeStepSeen: false })
  vi.spyOn(authApi, 'me').mockResolvedValue({ ...accountUser, themeStepSeen: false })

  await router.push('/settings/shortcuts').catch(() => undefined)

  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('welcome'))
  expect(router.currentRoute.value.query.redirect).toMatch(/^\/settings\//)
})

test('leaves the theme step for the login page once the server refuses the session', async () => {
  localStorage.clear()
  writeCachedUser(localStorage, { ...accountUser, themeStepSeen: false })
  let refuse = () => {}
  vi.spyOn(authApi, 'me').mockReturnValue(
    new Promise((_, reject) => (refuse = () => reject(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))))
  )
  await router.push('/welcome?redirect=/stats')
  expect(router.currentRoute.value.name).toBe('welcome')

  refuse()

  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
})
