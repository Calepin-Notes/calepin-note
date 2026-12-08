import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import type { Note } from '@calepin/shared'
import { buildNote } from '@/helpers/entities'
import { useNoteDraft } from './useNoteDraft'

const note = (id: string, title = '') =>
  ({
    ...buildNote({ userId: 'u', id, now: '2026-01-01T00:00:00.000Z' }, { notebookId: 'nb' }),
    title,
  }) as Note

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('loads the note and saves edits after a pause, merged', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const current = ref<Note | null>(note('a', 'Hello'))
  const draft = useNoteDraft(current, save, 100)
  expect(draft.title.value).toBe('Hello')

  draft.edit({ title: 'Hi' })
  draft.edit({ body: 'Text' })
  expect(save).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(100)

  expect(save).toHaveBeenCalledExactlyOnceWith('a', { title: 'Hi', body: 'Text' })
})

test('flushes pending edits when another note opens', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const current = ref<Note | null>(note('a'))
  const draft = useNoteDraft(current, save, 100)

  draft.edit({ title: 'Draft' })
  current.value = note('b', 'Other')
  await nextTick()

  expect(save).toHaveBeenCalledExactlyOnceWith('a', { title: 'Draft' })
  expect(draft.title.value).toBe('Other')
})

test('does not overwrite typing with stored updates', async () => {
  const current = ref<Note | null>(note('a', 'Stored'))
  const draft = useNoteDraft(current, vi.fn().mockResolvedValue(undefined), 100)

  draft.edit({ title: 'Typing' })
  current.value = note('a', 'Stored again')
  await nextTick()

  expect(draft.title.value).toBe('Typing')
})

test('ignores edits without an open note', () => {
  const save = vi.fn()
  const draft = useNoteDraft(ref<Note | null>(null), save, 100)

  draft.edit({ title: 'x' })

  expect(draft.title.value).toBe('')
})

test('ignores older stored values while a save is in flight', async () => {
  let finishSave: () => void = () => undefined
  const save = vi.fn(() => new Promise<void>((resolve) => (finishSave = resolve)))
  const current = ref<Note | null>(note('a', 'Old'))
  const draft = useNoteDraft(current, save, 100)

  draft.edit({ title: 'New' })
  await vi.advanceTimersByTimeAsync(100)
  current.value = note('a', 'Old')
  await nextTick()

  expect(draft.title.value).toBe('New')
  finishSave()
})

test('applies stored values once the save is done', async () => {
  const current = ref<Note | null>(note('a', 'Old'))
  const draft = useNoteDraft(current, vi.fn().mockResolvedValue(undefined), 100)

  draft.edit({ title: 'New' })
  await vi.advanceTimersByTimeAsync(100)
  current.value = note('a', 'From another tab')
  await nextTick()

  expect(draft.title.value).toBe('From another tab')
})

test('saves at once when the page is hidden', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const draft = useNoteDraft(ref<Note | null>(note('a')), save, 1000)

  draft.edit({ body: 'Last words' })
  window.dispatchEvent(new Event('pagehide'))

  expect(save).toHaveBeenCalledExactlyOnceWith('a', { body: 'Last words' })
})

test('never merges the previous note edits into the next one', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const current = ref<Note | null>(note('a'))
  const draft = useNoteDraft(current, save, 100)

  draft.edit({ title: 'For a' })
  current.value = note('b')
  draft.edit({ body: 'For b' })
  await vi.advanceTimersByTimeAsync(100)

  expect(save).toHaveBeenCalledWith('a', { title: 'For a' })
  expect(save).toHaveBeenCalledWith('b', { body: 'For b' })
  expect(save).toHaveBeenCalledTimes(2)
})
