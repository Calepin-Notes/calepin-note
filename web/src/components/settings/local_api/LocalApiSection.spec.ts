import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { buttonByText, cleanUpLibraryTest, dialogButton, mountWithStores } from '@/test/components'
import { startTestLibrary } from '@/test/library'
import type { LocalApiNative } from '@/helpers/desktop_local_api'
import { defaultLocalApiPort } from '@/helpers/local_api_settings'
import { useLocalApiStore } from '@/stores/local_api'
import LocalApiSection from './LocalApiSection.vue'

beforeEach(async () => {
  await startTestLibrary()
})
afterEach(cleanUpLibraryTest)

function fakeNative(): LocalApiNative {
  return {
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
    token: vi.fn(async () => 'token-1'),
    newToken: vi.fn(async () => 'token-2'),
    listen: vi.fn(async () => () => undefined),
    respond: vi.fn(async () => undefined),
  }
}

async function mountAttached(native = fakeNative()) {
  await useLocalApiStore().attach(native)
  const wrapper = mountWithStores(LocalApiSection)
  await flushPromises()
  return { wrapper, native }
}

test('is hidden without the desktop app', () => {
  const wrapper = mountWithStores(LocalApiSection)

  expect(wrapper.find('[data-testid="local-api-section"]').exists()).toBe(false)
})

test('is off by default', async () => {
  const { wrapper } = await mountAttached()

  expect(wrapper.find<HTMLInputElement>('input[type="checkbox"]').element.checked).toBe(false)
  expect(wrapper.get('[data-testid="local-api-status"]').text()).toBe('Off')
  expect(wrapper.find('[data-testid="local-api-token"]').exists()).toBe(false)
})

test('turning it on starts the server and shows its address', async () => {
  const { wrapper, native } = await mountAttached()

  await wrapper.get('input[type="checkbox"]').setValue(true)
  await flushPromises()

  expect(native.start).toHaveBeenCalledWith(defaultLocalApiPort)
  expect(wrapper.get('[data-testid="local-api-status"]').text()).toBe(
    `Running at http://127.0.0.1:${defaultLocalApiPort}`
  )
})

test('refuses a port out of range', async () => {
  const { wrapper } = await mountAttached()

  await wrapper.get('input[inputmode="numeric"]').setValue('80')
  await wrapper.get('form').trigger('submit')

  expect(wrapper.text()).toContain('Enter a port between 1024 and 65535.')
  expect(useLocalApiStore().settings.port).toBe(defaultLocalApiPort)
})

test('applies a new port', async () => {
  const { wrapper } = await mountAttached()

  await wrapper.get('input[inputmode="numeric"]').setValue('5000')
  await wrapper.get('form').trigger('submit')

  expect(useLocalApiStore().settings.port).toBe(5000)
})

test('explains a port in use', async () => {
  const native = fakeNative()
  vi.mocked(native.start).mockRejectedValue('port_in_use')
  const { wrapper } = await mountAttached(native)

  await wrapper.get('input[type="checkbox"]').setValue(true)
  await flushPromises()

  expect(wrapper.text()).toContain(`Another program already uses port ${defaultLocalApiPort}.`)
})

test('shows the token on request, with a first request to try', async () => {
  const { wrapper } = await mountAttached()
  await wrapper.get('input[type="checkbox"]').setValue(true)
  await flushPromises()

  await buttonByText(wrapper, 'Show the token').trigger('click')
  await flushPromises()

  const values = wrapper.findAll('[data-testid="copyable-value"]').map((value) => value.text())
  expect(values[0]).toBe('token-1')
  expect(values[1]).toContain('Authorization: Bearer token-1')
})

test('makes a new token after confirmation', async () => {
  const { wrapper, native } = await mountAttached()
  await wrapper.get('input[type="checkbox"]').setValue(true)
  await flushPromises()
  await buttonByText(wrapper, 'Show the token').trigger('click')
  await flushPromises()

  await buttonByText(wrapper, 'New token').trigger('click')
  await dialogButton(wrapper, 'Make a new token').trigger('click')
  await flushPromises()

  expect(native.newToken).toHaveBeenCalled()
  expect(wrapper.find('[data-testid="copyable-value"]').text()).toBe('token-2')
})
