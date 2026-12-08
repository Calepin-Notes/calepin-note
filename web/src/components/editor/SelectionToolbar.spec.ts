import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { toggleBold } from '@/editor/formatting'
import { testI18n } from '@/test/i18n'
import SelectionToolbar from './SelectionToolbar.vue'

test('sits at the given position and runs the chosen command', async () => {
  const wrapper = mount(SelectionToolbar, { props: { top: 40, left: 12 }, global: { plugins: [testI18n()] } })

  expect(wrapper.attributes('style')).toContain('top: 40px')
  expect(wrapper.findAll('button')).toHaveLength(12)
  await wrapper.get('button[aria-label="Bold (Ctrl/Cmd+B)"]').trigger('click')

  expect(wrapper.emitted('run')?.[0]?.[0]).toBe(toggleBold)
})
