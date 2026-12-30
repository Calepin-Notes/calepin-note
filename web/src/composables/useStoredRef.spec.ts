import { beforeEach, describe, expect, test, vi } from 'vitest'
import { effectScope, nextTick, ref, type Ref } from 'vue'
import type { SortMode } from '@/helpers/note_filters'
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

describe('across tabs', () => {
  function writtenByAnotherTab(value: string) {
    localStorage.setItem('k', value)
    window.dispatchEvent(new StorageEvent('storage', { key: 'k', newValue: value }))
  }

  test('keeps its own value unless asked', () => {
    const sort = useStoredRef('k', parseSortMode)
    writtenByAnotherTab('"title"')
    expect(sort.value).toBe('updated')
  })

  test('takes what another tab wrote, without writing it back', async () => {
    const scope = effectScope()
    const sort = scope.run(() => useStoredRef('k', parseSortMode, { acrossTabs: true })) as Ref<SortMode>
    writtenByAnotherTab('"title"')
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    localStorage.setItem('k', '"created"')
    setItem.mockClear()
    await nextTick()

    expect(sort.value).toBe('title')
    expect(setItem).not.toHaveBeenCalled()
    setItem.mockRestore()
    scope.stop()
  })

  test('still writes its own changes afterwards, and stops listening with its scope', async () => {
    const scope = effectScope()
    const sort = scope.run(() => useStoredRef('k', parseSortMode, { acrossTabs: true })) as Ref<SortMode>
    writtenByAnotherTab('"title"')
    await nextTick()
    sort.value = 'created'
    await nextTick()
    expect(localStorage.getItem('k')).toBe('"created"')

    scope.stop()
    writtenByAnotherTab('"title"')
    expect(sort.value).toBe('created')
  })
})
