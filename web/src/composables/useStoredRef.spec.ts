import { beforeEach, expect, test, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { parseSortMode } from '@/helpers/preferences'
import { useStoredRef } from './useStoredRef'

beforeEach(() => localStorage.clear())

test('reads the stored value through the parser', () => {
  localStorage.setItem('k', '"title"')
  expect(useStoredRef('k', parseSortMode).value).toBe('title')
})

test('persists changes', async () => {
  const sort = useStoredRef('k', parseSortMode)
  sort.value = 'created'
  await nextTick()
  expect(localStorage.getItem('k')).toBe('"created"')
})

test('does not write a value the storage already has', async () => {
  const sort = useStoredRef('k', parseSortMode)
  localStorage.setItem('k', '"title"')
  const setItem = vi.spyOn(Storage.prototype, 'setItem')

  sort.value = 'title'
  await nextTick()

  expect(setItem).not.toHaveBeenCalled()
  setItem.mockRestore()
})

test('reads again under a new key', async () => {
  localStorage.setItem('alice', '"title"')
  const key = ref('alice')
  const sort = useStoredRef(key, parseSortMode)

  key.value = 'bob'
  await nextTick()

  expect(sort.value).toBe('updated')
  expect(localStorage.getItem('alice')).toBe('"title"')
})
