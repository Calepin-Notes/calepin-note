import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { columnBounds } from '@/helpers/layout'
import { useLayoutStore } from './layout'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

test('resizes within bounds and toggles columns', async () => {
  const layout = useLayoutStore()

  layout.resize('sidebar', 5)
  layout.toggle('list')
  await nextTick()

  expect(layout.columns.sidebar.width).toBe(columnBounds.sidebar.min)
  expect(layout.columns.list.collapsed).toBe(true)
  expect(JSON.parse(localStorage.getItem('layout.columns') ?? '{}').list.collapsed).toBe(true)
})
