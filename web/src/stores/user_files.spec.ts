import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import type { UserFilesInfo, UserFilesNative } from '@/helpers/desktop_user_files'
import { userFilesSettingName } from '@/helpers/user_files'
import { useUserFilesStore } from './user_files'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

function fakeNative(info: Partial<UserFilesInfo> = {}): UserFilesNative {
  return {
    info: vi.fn(async () => ({ dir: '/data', init: true, styles: true, ...info })),
    openDir: vi.fn(async () => undefined),
    url: vi.fn(async (name: string) => `userfiles://localhost/${name}`),
  }
}

test('is off by default and unavailable until started', () => {
  const store = useUserFilesStore()

  expect(store.enabled).toBe(false)
  expect(store.available).toBe(false)
  expect(store.styles).toEqual({ kind: 'off' })
})

test('switched off, runs nothing and only learns the folder', async () => {
  const importer = vi.fn(async () => ({}))
  const store = useUserFilesStore()

  await store.start(fakeNative(), null, importer)

  expect(store.available).toBe(true)
  expect(store.dir).toBe('/data')
  expect(importer).not.toHaveBeenCalled()
  expect(store.init).toEqual({ kind: 'off' })
})

test('switched on, tells what became of each file', async () => {
  localStorage.setItem(userFilesSettingName, 'true')
  const store = useUserFilesStore()

  await store.start(fakeNative({ styles: false }), Promise.resolve(false), async () => ({}))

  expect(store.styles).toEqual({ kind: 'missing' })
  expect(store.init).toEqual({ kind: 'loaded' })
})

test('marks both files failed when the native side cannot tell which are there', async () => {
  localStorage.setItem(userFilesSettingName, 'true')
  const native = fakeNative()
  vi.mocked(native.info).mockRejectedValue(new Error('no folder'))
  const store = useUserFilesStore()

  await store.start(native, Promise.resolve(true), async () => ({}))

  expect(store.styles).toEqual({ kind: 'failed', message: null })
  expect(store.init).toEqual({ kind: 'failed', message: null })
})

test('keeps the switch on this device and asks for a reload when it changes', async () => {
  const store = useUserFilesStore()

  store.enabled = true
  await nextTick()

  expect(localStorage.getItem(userFilesSettingName)).toBe('true')
  expect(store.reloadNeeded).toBe(true)
  store.enabled = false
  expect(store.reloadNeeded).toBe(false)
})

test('opens the folder through the native side', async () => {
  const native = fakeNative()
  const store = useUserFilesStore()
  await store.start(native, null, async () => ({}))

  await store.openDir()

  expect(native.openDir).toHaveBeenCalled()
})
