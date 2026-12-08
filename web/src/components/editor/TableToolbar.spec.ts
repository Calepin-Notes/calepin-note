import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { tableCommands } from '@/editor/tables'
import { testI18n } from '@/test/i18n'
import TableToolbar from './TableToolbar.vue'

test('offers every table command and runs the chosen one', async () => {
  const wrapper = mount(TableToolbar, { global: { plugins: [testI18n()] } })

  expect(wrapper.findAll('button')).toHaveLength(13)
  await wrapper.get('button[aria-label="Add a row below"]').trigger('click')

  expect(wrapper.emitted('run')?.[0]?.[0]).toBe(tableCommands.insertRowAfter)
})
