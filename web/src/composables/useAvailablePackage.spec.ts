import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, test, vi } from 'vitest'
import { PACKAGE_EVENT, type UpdateNative } from '@/helpers/desktop_update'
import { useDesktopUpdateStore } from '@/stores/desktop_update'
import { withSetup } from '@/test/components'
import { useAvailablePackage } from './useAvailablePackage'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

/** A native side that found `version`, and its event. */
function fakeNative(version: string | null) {
  const handlers = new Map<string, () => void>()
  const unlisten = vi.fn()
  let found = version
  const native: UpdateNative = {
    async listen(event, handler) {
      handlers.set(event, handler)
      return unlisten
    },
    available: async () => found,
  }
  return {
    native,
    unlisten,
    find(next: string) {
      found = next
      handlers.get(PACKAGE_EVENT)?.()
    },
  }
}

test('takes the version found before the screen opened', async () => {
  withSetup(() => useAvailablePackage(fakeNative('1.1.0').native))
  await flushPromises()

  expect(useDesktopUpdateStore().available).toBe('1.1.0')
})

test('takes a version found while the screen is shown', async () => {
  const side = fakeNative(null)
  withSetup(() => useAvailablePackage(side.native))
  await flushPromises()
  expect(useDesktopUpdateStore().available).toBeNull()

  side.find('1.2.0')
  await flushPromises()

  expect(useDesktopUpdateStore().available).toBe('1.2.0')
})

test('a native side that fails tells nothing', async () => {
  const fail = () => Promise.reject(new Error('refused'))
  withSetup(() => useAvailablePackage({ listen: fail, available: fail }))
  await flushPromises()

  expect(useDesktopUpdateStore().available).toBeNull()
})

test('stops listening with the screen', async () => {
  const side = fakeNative(null)
  const { wrapper } = withSetup(() => useAvailablePackage(side.native))
  await flushPromises()

  wrapper.unmount()

  expect(side.unlisten).toHaveBeenCalledOnce()
})

test('does nothing on the web', async () => {
  withSetup(() => useAvailablePackage())
  await flushPromises()

  expect(useDesktopUpdateStore().available).toBeNull()
})
