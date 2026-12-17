import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { mountWithStores } from '@/test/components'
import { testCodeMirror } from '@/test/plugins'
import { createPluginApi } from '@/plugins/api'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import PluginNotice from './PluginNotice.vue'

beforeEach(() => {
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.restoreAllMocks()
})

function api() {
  return createPluginApi(
    { id: 'p', name: 'Stamps', version: '1' },
    usePluginRegistryStore().host,
    testCodeMirror
  )
}

test('stays an empty live region until a plugin speaks', () => {
  const wrapper = mountWithStores(PluginNotice)

  expect(wrapper.get('[role="status"]').text()).toBe('')
})

test("shows a plugin's message as plain text, with its name", async () => {
  const wrapper = mountWithStores(PluginNotice)

  api().ui.notify('<b>Saved</b>')
  await flushPromises()

  expect(wrapper.get('[role="status"]').text()).toBe('Stamps: <b>Saved</b>')
  expect(wrapper.find('b').exists()).toBe(false)
})

test('tells which plugin failed', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const wrapper = mountWithStores(PluginNotice)

  usePluginRegistryStore().call({ id: 'p', name: 'Stamps' }, () => {
    throw new Error('broken')
  })
  await flushPromises()

  expect(wrapper.get('[role="status"]').text()).toBe('Stamps could not finish that action.')
})
