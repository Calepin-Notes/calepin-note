import { beforeEach, expect, test } from 'vitest'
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

test('reads again under a new key', async () => {
  localStorage.setItem('alice', '"title"')
  const key = ref('alice')
  const sort = useStoredRef(key, parseSortMode)

  key.value = 'bob'
  await nextTick()

  expect(sort.value).toBe('updated')
  expect(localStorage.getItem('alice')).toBe('"title"')
})
