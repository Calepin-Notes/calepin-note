import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { buttonByText, dialogButton, mountWithStores } from '@/test/components'
import { fakePluginsNative, testEntry } from '@/test/plugins'
import type { PluginEntry } from '@/helpers/desktop_plugins'
import { usePluginsStore } from '@/stores/plugins'
import PluginsSection from './PluginsSection.vue'

beforeEach(() => {
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.restoreAllMocks()
})

function fakeDocument() {
  return { createElement: document.createElement.bind(document), head: document.createElement('head') }
}

async function mountStarted(
  entries: PluginEntry[] = [testEntry('off')],
  native = fakePluginsNative(entries)
) {
  await usePluginsStore().start(native, async () => ({}), fakeDocument())
  const wrapper = mountWithStores(PluginsSection)
  await flushPromises()
  return { wrapper, native }
}

test('is hidden without the desktop app', () => {
  const wrapper = mountWithStores(PluginsSection)

  expect(wrapper.find('[data-testid="plugins-section"]').exists()).toBe(false)
})

test('says how to add a plugin when there is none', async () => {
  const { wrapper } = await mountStarted([])

  expect(wrapper.text()).toContain('No plugin yet.')
})

test('turns a plugin on only once the user confirms', async () => {
  const { wrapper, native } = await mountStarted()

  await wrapper.get('[data-testid="plugin-word-count"] input').setValue(true)
  await flushPromises()
  expect(native.approve).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('Turn on Word count?')

  await dialogButton(wrapper, 'Turn on').trigger('click')
  await flushPromises()

  expect(native.approve).toHaveBeenCalledWith('word-count', 'fp-word-count')
  expect(wrapper.text()).toContain('reload it to apply your changes')
})

test('cancelling the confirmation approves nothing', async () => {
  const { wrapper, native } = await mountStarted()

  await wrapper.get('[data-testid="plugin-word-count"] input').setValue(true)
  await dialogButton(wrapper, 'Cancel').trigger('click')
  await flushPromises()

  expect(native.approve).not.toHaveBeenCalled()
})

test('says so when the files changed before the approval', async () => {
  const native = fakePluginsNative([testEntry('off')])
  vi.mocked(native.approve).mockRejectedValue('changed')
  const { wrapper } = await mountStarted(undefined, native)

  await wrapper.get('[data-testid="plugin-word-count"] input').setValue(true)
  await dialogButton(wrapper, 'Turn on').trigger('click')
  await flushPromises()

  expect(wrapper.text()).toContain('Its files changed meanwhile: check them, then try again.')
})

test('turns a plugin off without asking', async () => {
  const { wrapper, native } = await mountStarted([testEntry('on')])

  await wrapper.get('[data-testid="plugin-word-count"] input').setValue(false)
  await flushPromises()

  expect(native.revoke).toHaveBeenCalledWith('word-count')
})

test('opens the folder and looks again', async () => {
  const { wrapper, native } = await mountStarted()

  await buttonByText(wrapper, 'Open the plugins folder').trigger('click')
  await buttonByText(wrapper, 'Look again').trigger('click')
  await flushPromises()

  expect(native.openDir).toHaveBeenCalled()
  expect(native.list).toHaveBeenCalledTimes(2)
})

test('says so when the plugins cannot be read', async () => {
  const native = fakePluginsNative()
  vi.mocked(native.list).mockRejectedValue(new Error('denied'))
  const { wrapper } = await mountStarted(undefined, native)

  expect(wrapper.text()).toContain('The plugins could not be read.')
})

test('forgets the approval of a changed plugin without a confirmation', async () => {
  const { wrapper, native } = await mountStarted([testEntry('changed')])
  vi.mocked(native.list).mockResolvedValue([testEntry('off')])

  await buttonByText(wrapper, 'Forget the approval of Word count').trigger('click')
  await flushPromises()

  expect(native.revoke).toHaveBeenCalledWith('word-count')
  expect(wrapper.get('[data-testid="plugin-state"]').text()).toBe('Off')
})
