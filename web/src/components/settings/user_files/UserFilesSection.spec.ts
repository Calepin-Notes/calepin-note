import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { buttonByText, mountWithStores } from '@/test/components'
import type { UserFilesInfo, UserFilesNative } from '@/helpers/desktop_user_files'
import { userFilesSettingName } from '@/helpers/user_files'
import { useUserFilesStore } from '@/stores/user_files'
import UserFilesSection from './UserFilesSection.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.restoreAllMocks()
})

function fakeNative(info: Partial<UserFilesInfo> = {}): UserFilesNative {
  return {
    info: vi.fn(async () => ({ dir: '/Users/me/app', init: true, styles: true, ...info })),
    openDir: vi.fn(async () => undefined),
    url: vi.fn(async (name: string) => `userfiles://localhost/${name}`),
  }
}

async function mountStarted(native = fakeNative(), stylesLoaded: Promise<boolean> | null = null) {
  await useUserFilesStore().start(native, stylesLoaded, async () => ({}))
  const wrapper = mountWithStores(UserFilesSection)
  await flushPromises()
  return { wrapper, native }
}

const toggle = (wrapper: Awaited<ReturnType<typeof mountStarted>>['wrapper']) =>
  wrapper.get('input[type="checkbox"]')

test('is hidden without the desktop app', () => {
  const wrapper = mountWithStores(UserFilesSection)

  expect(wrapper.find('[data-testid="user-files-section"]').exists()).toBe(false)
})

test('is off by default, with the warning and the folder', async () => {
  const { wrapper } = await mountStarted()

  expect((toggle(wrapper).element as HTMLInputElement).checked).toBe(false)
  expect(wrapper.text()).toContain('init.js runs with all the app can do')
  expect(wrapper.get('[data-testid="user-files-dir"]').text()).toBe('/Users/me/app')
  expect(wrapper.find('[data-testid="user-file-init.js"]').exists()).toBe(false)
})

test('turning it on asks for a reload and keeps the switch', async () => {
  const reload = vi.fn()
  vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload })
  const { wrapper } = await mountStarted()

  await toggle(wrapper).setValue(true)
  await buttonByText(wrapper, 'Reload the app').trigger('click')

  expect(localStorage.getItem(userFilesSettingName)).toBe('true')
  expect(wrapper.text()).toContain('reload it to apply this change')
  expect(reload).toHaveBeenCalled()
})

test('on at startup, shows what became of each file', async () => {
  localStorage.setItem(userFilesSettingName, 'true')
  const native = fakeNative({ styles: false })
  const importer = vi.fn(async () => {
    throw new Error('boom')
  })
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  await useUserFilesStore().start(native, Promise.resolve(false), importer)
  const wrapper = mountWithStores(UserFilesSection)
  await flushPromises()

  expect(wrapper.get('[data-testid="user-file-styles.css"]').text()).toContain('Not found')
  expect(wrapper.get('[data-testid="user-file-init.js"]').text()).toContain('Failed: boom')
})

test('opens the folder, and says so when it cannot', async () => {
  const native = fakeNative()
  vi.mocked(native.openDir).mockRejectedValueOnce(new Error('no'))
  const { wrapper } = await mountStarted(native)

  await buttonByText(wrapper, 'Open the folder').trigger('click')
  await flushPromises()

  expect(native.openDir).toHaveBeenCalled()
  expect(wrapper.text()).toContain('The folder could not be opened.')
})
