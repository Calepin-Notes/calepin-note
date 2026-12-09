import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { useLayoutStore } from '@/stores/layout'
import { testI18n } from '@/test/i18n'
import ColumnHeaderButton from './ColumnHeaderButton.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

function mountButton(column: 'sidebar' | 'list', stacked: boolean) {
  return mount(ColumnHeaderButton, {
    props: { column, stacked },
    global: { plugins: [testI18n()] },
  })
}

test('folds the column to the left side by side', async () => {
  const wrapper = mountButton('sidebar', false)

  await wrapper.get('button[aria-label="Hide sidebar"]').trigger('click')

  expect(useLayoutStore().columns.sidebar.collapsed).toBe(true)
  expect(wrapper.get('button').attributes('aria-label')).toBe('Show sidebar')
})

test('goes back to the column on a phone instead of folding it', async () => {
  const wrapper = mountButton('list', true)

  await wrapper.get('button[aria-label="Back to notes"]').trigger('click')

  expect(wrapper.emitted('back')).toHaveLength(1)
  expect(useLayoutStore().columns.list.collapsed).toBe(false)
})

test('names the sidebar as the way back from the list', () => {
  expect(mountButton('sidebar', true).get('button').attributes('aria-label')).toBe('Back to notebooks')
})
