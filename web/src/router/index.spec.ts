import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { router } from './index'

vi.mock('@/pages/shared/SharedNotePage.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/pages/legal/LegalPage.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/pages/auth/LoginPage.vue', () => ({ default: { template: '<div />' } }))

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

  await router.push('/settings')

  expect(load).toHaveBeenCalled()
  expect(router.currentRoute.value.name).toBe('login')
  expect(router.currentRoute.value.query.redirect).toBe('/settings')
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
