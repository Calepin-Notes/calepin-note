import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { TEST_USER_ID } from '@/db/test_database'
import { startTestLibrary } from '@/test/library'
import type { Keychain } from '@/helpers/desktop_keychain'

/** The desktop app's keychain, in memory. */
const items = new Map<string, string>()
const keychain: Keychain = {
  load: (user) => Promise.resolve(items.get(user) ?? null),
  save: (user, value) => {
    items.set(user, value)
    return Promise.resolve()
  },
  clear: (user) => {
    items.delete(user)
    return Promise.resolve()
  },
}

vi.mock('@/helpers/desktop_keychain', async (original) => ({
  ...(await original<typeof import('@/helpers/desktop_keychain')>()),
  desktopKeychain: () => keychain,
}))

const { useAssistantStore } = await import('./assistant')
const { useLibraryStore } = await import('./library')

beforeEach(async () => {
  localStorage.clear()
  items.clear()
  await startTestLibrary()
})
afterEach(() => useLibraryStore().stop())

test('keeps the keys of the account in the keychain, not in localStorage', async () => {
  const assistant = useAssistantStore()
  await flushPromises()

  assistant.setKey('anthropic', 'sk-ant-test')
  await flushPromises()

  expect(JSON.parse(items.get(TEST_USER_ID) ?? '{}').anthropic).toBe('sk-ant-test')
  expect(localStorage.getItem(`assistant.keys.${TEST_USER_ID}`)).toBeNull()
})

test('offers the assistant with a key read from the keychain', async () => {
  items.set(TEST_USER_ID, JSON.stringify({ anthropic: 'sk-ant-saved' }))
  const assistant = useAssistantStore()

  assistant.update('enabled', true)
  await flushPromises()

  expect(assistant.available).toBe(true)
})

test('forgets the keys of the account in the keychain', async () => {
  items.set(TEST_USER_ID, JSON.stringify({ anthropic: 'sk-ant-saved' }))
  const assistant = useAssistantStore()
  await flushPromises()

  assistant.forgetKeys()
  await flushPromises()

  expect(items.has(TEST_USER_ID)).toBe(false)
  expect(assistant.keys.anthropic).toBe('')
})
