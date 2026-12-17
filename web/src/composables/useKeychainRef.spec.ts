import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { parseAssistantKeys, emptyAssistantKeys } from '@/helpers/assistant_settings'
import { NO_KEYCHAIN, type Keychain } from '@/helpers/desktop_keychain'
import { useKeychainRef } from './useKeychainRef'

beforeEach(() => localStorage.clear())

const ALICE = 'alice-id'
const BOB = 'bob-id'
const keysOf = (anthropic: string) => ({ ...emptyAssistantKeys, anthropic })

/** A keychain in memory; `failWith` makes every call reject. */
function memoryKeychain(saved: Record<string, string> = {}, failWith?: unknown) {
  const items = new Map(Object.entries(saved))
  const fail = () => (failWith === undefined ? null : Promise.reject(failWith))
  const keychain: Keychain = {
    load: vi.fn((user: string) => fail() ?? Promise.resolve(items.get(user) ?? null)),
    save: vi.fn((user: string, value: string) => {
      const failed = fail()
      if (failed) return failed
      items.set(user, value)
      return Promise.resolve()
    }),
    clear: vi.fn((user: string) => {
      items.delete(user)
      return fail() ?? Promise.resolve()
    }),
  }
  return { keychain, items }
}

function keysRef(user: string | null, keychain: Keychain, storageKey = 'assistant.keys') {
  const userId = ref(user)
  const keys = useKeychainRef(userId, () => storageKey, parseAssistantKeys, keychain)
  return { userId, keys }
}

test('reads the keys of the account from the keychain', async () => {
  const { keychain } = memoryKeychain({ [ALICE]: JSON.stringify(keysOf('sk-a')) })

  const { keys } = keysRef(ALICE, keychain)
  await flushPromises()

  expect(keys.state.value.anthropic).toBe('sk-a')
})

test('saves a changed key to the keychain, never to localStorage', async () => {
  const { keychain, items } = memoryKeychain()
  const { keys } = keysRef(ALICE, keychain)
  await flushPromises()

  keys.state.value = keysOf('sk-new')
  await flushPromises()

  expect(JSON.parse(items.get(ALICE) ?? '{}').anthropic).toBe('sk-new')
  expect(localStorage.getItem('assistant.keys')).toBeNull()
})

test('does not write back the keys it has just read', async () => {
  const { keychain } = memoryKeychain({ [ALICE]: JSON.stringify(keysOf('sk-a')) })

  keysRef(ALICE, keychain)
  await flushPromises()

  expect(keychain.save).not.toHaveBeenCalled()
})

test('moves keys left in localStorage by an earlier version to the keychain', async () => {
  localStorage.setItem('assistant.keys', JSON.stringify(keysOf('sk-old')))
  const { keychain, items } = memoryKeychain()

  const { keys } = keysRef(ALICE, keychain)
  await flushPromises()

  expect(keys.state.value.anthropic).toBe('sk-old')
  expect(JSON.parse(items.get(ALICE) ?? '{}').anthropic).toBe('sk-old')
  expect(localStorage.getItem('assistant.keys')).toBeNull()
})

test('keeps the keys in localStorage when they cannot be moved (a note window)', async () => {
  localStorage.setItem('assistant.keys', JSON.stringify(keysOf('sk-old')))
  const { keychain } = memoryKeychain()
  vi.mocked(keychain.save).mockRejectedValue('not allowed')

  const { keys } = keysRef(ALICE, keychain)
  await flushPromises()

  expect(keys.state.value.anthropic).toBe('sk-old')
  expect(localStorage.getItem('assistant.keys')).not.toBeNull()
})

test('prefers the keychain to a leftover in localStorage, and drops the leftover', async () => {
  localStorage.setItem('assistant.keys', JSON.stringify(keysOf('sk-old')))
  const { keychain } = memoryKeychain({ [ALICE]: JSON.stringify(keysOf('sk-a')) })

  const { keys } = keysRef(ALICE, keychain)
  await flushPromises()

  expect(keys.state.value.anthropic).toBe('sk-a')
  expect(localStorage.getItem('assistant.keys')).toBeNull()
})

test('uses localStorage when the system has no keychain', async () => {
  localStorage.setItem('assistant.keys', JSON.stringify(keysOf('sk-web')))
  const { keychain } = memoryKeychain({}, NO_KEYCHAIN)
  const { keys } = keysRef(ALICE, keychain)
  await flushPromises()

  keys.state.value = keysOf('sk-changed')
  await nextTick()

  expect(JSON.parse(localStorage.getItem('assistant.keys') ?? '{}').anthropic).toBe('sk-changed')
})

test('never writes the keys in plain storage when the keychain refuses access', async () => {
  const { keychain } = memoryKeychain({}, 'access denied')
  const { keys } = keysRef(ALICE, keychain)
  await flushPromises()

  keys.state.value = keysOf('sk-secret')
  await flushPromises()

  expect(keys.state.value.anthropic).toBe('sk-secret')
  expect(localStorage.getItem('assistant.keys')).toBeNull()
})

test('reads the keys of the next account when another one opens', async () => {
  const { keychain } = memoryKeychain({
    [ALICE]: JSON.stringify(keysOf('sk-a')),
    [BOB]: JSON.stringify(keysOf('sk-b')),
  })
  const { userId, keys } = keysRef(ALICE, keychain)
  await flushPromises()

  userId.value = BOB
  await flushPromises()

  expect(keys.state.value.anthropic).toBe('sk-b')
})

test('drops a late answer for an account that is no longer open', async () => {
  let answerAlice: (value: string) => void = () => undefined
  const { keychain } = memoryKeychain({ [BOB]: JSON.stringify(keysOf('sk-b')) })
  vi.mocked(keychain.load).mockImplementationOnce(
    () => new Promise<string>((resolve) => (answerAlice = resolve))
  )
  const { userId, keys } = keysRef(ALICE, keychain)

  userId.value = BOB
  await flushPromises()
  answerAlice(JSON.stringify(keysOf('sk-a')))
  await flushPromises()

  expect(keys.state.value.anthropic).toBe('sk-b')
})

test('writes nothing while the keychain has not answered', async () => {
  const { keychain } = memoryKeychain()
  vi.mocked(keychain.load).mockReturnValueOnce(new Promise<string | null>(() => undefined))
  const { keys } = keysRef(ALICE, keychain)

  keys.state.value = keysOf('sk-early')
  await flushPromises()

  expect(localStorage.getItem('assistant.keys')).toBeNull()
  expect(keychain.save).not.toHaveBeenCalled()
  expect(keys.inKeychain.value).toBe(false)
})

test('says whether the keys are in the keychain', async () => {
  const inKeychain = keysRef(ALICE, memoryKeychain().keychain)
  const inStorage = keysRef(ALICE, memoryKeychain({}, NO_KEYCHAIN).keychain)
  await flushPromises()

  expect(inKeychain.keys.inKeychain.value).toBe(true)
  expect(inStorage.keys.inKeychain.value).toBe(false)
})

test('leaves the keychain alone while no account is open', async () => {
  const { keychain } = memoryKeychain()

  const { keys } = keysRef(null, keychain)
  await flushPromises()

  expect(keychain.load).not.toHaveBeenCalled()
  expect(keys.state.value).toEqual(emptyAssistantKeys)
})

test('forgets the keys in memory, in the keychain and in localStorage', async () => {
  const { keychain, items } = memoryKeychain({ [ALICE]: JSON.stringify(keysOf('sk-a')) })
  const { keys } = keysRef(ALICE, keychain)
  await flushPromises()

  keys.forget()
  await flushPromises()

  expect(keys.state.value).toEqual(emptyAssistantKeys)
  expect(items.has(ALICE)).toBe(false)
  expect(keychain.save).not.toHaveBeenCalled()
})
