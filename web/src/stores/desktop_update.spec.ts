import { beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useDesktopUpdateStore } from './desktop_update'
import { useOnboardingStore } from './onboarding'
import { useTourStore } from './tour'
import { useWhatsNewStore } from './whats_new'

vi.mock('@/helpers/app_version', () => ({ appVersion: '1.0.0' }))

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

function storeWith(version: string | null) {
  const store = useDesktopUpdateStore()
  store.available = version
  return store
}

test('announces nothing until a newer version is found', () => {
  expect(storeWith(null).announced).toBeNull()
})

test('announces the newer version', () => {
  expect(storeWith('1.1.0').announced).toBe('1.1.0')
})

test('a closed notice stays closed at the next launch, until a later version', async () => {
  storeWith('1.1.0').dismiss()
  await nextTick()
  setActivePinia(createPinia())

  const store = storeWith('1.1.0')
  expect(store.announced).toBeNull()

  store.available = '1.2.0'
  expect(store.announced).toBe('1.2.0')
})

test('waits for the assistant, the tour and the news to close', () => {
  const store = storeWith('1.1.0')
  const covers = [useOnboardingStore(), useWhatsNewStore()]

  for (const cover of covers) {
    cover.open = true
    expect(store.announced).toBeNull()
    cover.open = false
    expect(store.announced).toBe('1.1.0')
  }
  useTourStore().start()
  expect(store.announced).toBeNull()
})
