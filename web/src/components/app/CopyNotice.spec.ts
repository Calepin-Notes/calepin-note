import { afterEach, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { useCopy } from '@/composables/useCopy'
import { testI18n } from '@/test/i18n'
import CopyNotice from './CopyNotice.vue'

afterEach(() => vi.unstubAllGlobals())

test('announces a copied id', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.resolve() } })
  const wrapper = mount(CopyNotice, { global: { plugins: [testI18n()] } })

  await useCopy().copyId('x')
  await wrapper.vm.$nextTick()

  expect(wrapper.get('[role="status"]').text()).toBe('ID copied')
})

test('announces a failed copy', async () => {
  vi.stubGlobal('navigator', {})
  const wrapper = mount(CopyNotice, { global: { plugins: [testI18n()] } })

  await useCopy().copyId('x')
  await wrapper.vm.$nextTick()

  expect(wrapper.get('[role="status"]').text()).toBe('Could not copy the ID')
})
