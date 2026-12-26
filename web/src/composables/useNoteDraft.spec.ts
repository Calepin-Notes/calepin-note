import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import type { Note } from '@calepin/shared'
import { buildNote } from '@/helpers/entities'
import { isStaleDraft, type DraftGuard } from '@/helpers/draft_sync'
import { useNoteDraft, type NoteDraftChanges } from './useNoteDraft'

const note = (id: string, title = '', extra: Partial<Note> = {}) =>
  ({
    ...buildNote({ userId: 'u', id, now: '2026-01-01T00:00:00.000Z' }, { notebookId: 'nb' }),
    title,
    ...extra,
  }) as Note

const saved = () => vi.fn().mockResolvedValue(true)

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('loads the note and saves edits after a pause, merged', async () => {
  const save = saved()
  const current = ref<Note | null>(note('a', 'Hello'))
  const draft = useNoteDraft(current, save, { delay: 100 })
  expect(draft.title.value).toBe('Hello')

  draft.edit({ title: 'Hi' })
  draft.edit({ body: 'Text' })
  expect(save).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(100)

  expect(save).toHaveBeenCalledExactlyOnceWith(
    'a',
    { title: 'Hi', body: 'Text' },
    { revision: 0, expected: { title: 'Hello', body: '' } }
  )
})

test('flushes pending edits when another note opens', async () => {
  const save = saved()
  const current = ref<Note | null>(note('a'))
  const draft = useNoteDraft(current, save, { delay: 100 })

  draft.edit({ title: 'Draft' })
  current.value = note('b', 'Other')
  await nextTick()
  await vi.advanceTimersByTimeAsync(0)

  expect(save).toHaveBeenCalledExactlyOnceWith(
    'a',
    { title: 'Draft' },
    { revision: 0, expected: { title: '' } }
  )
  expect(draft.title.value).toBe('Other')
})

test('does not overwrite typing with stored updates from another tab', async () => {
  const current = ref<Note | null>(note('a', 'Stored'))
  const draft = useNoteDraft(current, saved(), { delay: 100 })

  draft.edit({ title: 'Typing' })
  current.value = note('a', 'Stored again')
  await nextTick()

  expect(draft.title.value).toBe('Typing')
})

test('ignores edits without an open note', () => {
  const save = vi.fn()
  const draft = useNoteDraft(ref<Note | null>(null), save, { delay: 100 })

  draft.edit({ title: 'x' })

  expect(draft.title.value).toBe('')
})

test('ignores older stored values while a save is in flight', async () => {
  let finishSave: (value: boolean) => void = () => undefined
  const save = vi.fn(() => new Promise<boolean>((resolve) => (finishSave = resolve)))
  const current = ref<Note | null>(note('a', 'Old'))
  const draft = useNoteDraft(current, save, { delay: 100 })

  draft.edit({ title: 'New' })
  await vi.advanceTimersByTimeAsync(100)
  current.value = note('a', 'Old')
  await nextTick()

  expect(draft.title.value).toBe('New')
  finishSave(true)
})

test('applies stored values once the save is done', async () => {
  const current = ref<Note | null>(note('a', 'Old'))
  const draft = useNoteDraft(current, saved(), { delay: 100 })

  draft.edit({ title: 'New' })
  await vi.advanceTimersByTimeAsync(100)
  current.value = note('a', 'From another tab')
  await nextTick()

  expect(draft.title.value).toBe('From another tab')
})

test('saves at once when the page is hidden', async () => {
  const save = saved()
  const draft = useNoteDraft(ref<Note | null>(note('a')), save, { delay: 1000 })

  draft.edit({ body: 'Last words' })
  window.dispatchEvent(new Event('pagehide'))
  await vi.advanceTimersByTimeAsync(0)

  expect(save).toHaveBeenCalledOnce()
  expect(save.mock.calls[0]?.[1]).toEqual({ body: 'Last words' })
})

test('takes a server version that replaced the note instead of saving the stale draft over it', async () => {
  const save = saved()
  const current = ref<Note | null>(note('a', 'Title', { revision: 1, body: 'line' }))
  const draft = useNoteDraft(current, save, { delay: 100 })

  draft.edit({ body: 'my line' })
  current.value = note('a', 'Title', { revision: 2, body: 'their line' })
  await nextTick()
  await vi.advanceTimersByTimeAsync(500)

  expect(draft.body.value).toBe('their line')
  expect(save).not.toHaveBeenCalled()
})

test('keeps unsaved edits that merge cleanly with the server version', async () => {
  const save = saved()
  const current = ref<Note | null>(note('a', 'Title', { revision: 1, body: 'a\nb\nc' }))
  const draft = useNoteDraft(current, save, { delay: 100 })

  draft.edit({ body: 'A\nb\nc' })
  current.value = note('a', 'Title', { revision: 2, body: 'a\nb\nC' })
  await nextTick()
  await vi.advanceTimersByTimeAsync(100)

  expect(draft.body.value).toBe('A\nb\nC')
  expect(save).toHaveBeenCalledExactlyOnceWith(
    'a',
    { body: 'A\nb\nC' },
    { revision: 2, expected: { body: 'a\nb\nC' } }
  )
})

test('loads a server version at once when nothing is pending', async () => {
  const current = ref<Note | null>(note('a', 'Title', { revision: 1, body: 'old' }))
  const draft = useNoteDraft(current, saved(), { delay: 100 })

  current.value = note('a', 'Restored', { revision: 3, body: 'restored' })
  await nextTick()

  expect(draft.title.value).toBe('Restored')
  expect(draft.body.value).toBe('restored')
})

test('an accepted push of the saved content changes nothing', async () => {
  const save = saved()
  const current = ref<Note | null>(note('a', 'Title', { revision: 1, body: 'one' }))
  const draft = useNoteDraft(current, save, { delay: 100 })

  draft.edit({ body: 'two' })
  await vi.advanceTimersByTimeAsync(100)
  draft.edit({ body: 'three' })
  current.value = note('a', 'Title', { revision: 2, body: 'two' })
  await nextTick()
  await vi.advanceTimersByTimeAsync(100)

  expect(draft.body.value).toBe('three')
  expect(save).toHaveBeenLastCalledWith('a', { body: 'three' }, { revision: 2, expected: { body: 'two' } })
})

test('a refused save keeps the edits and rebases them once the server version shows', async () => {
  let stored = note('a', 'Title', { revision: 1, body: 'line' })
  const save = vi.fn(async (_id: string, changes: NoteDraftChanges, guard: DraftGuard) => {
    if (isStaleDraft(stored, guard)) return false
    stored = { ...stored, ...changes }
    return true
  })
  const current = ref<Note | null>(stored)
  const draft = useNoteDraft(current, save, { delay: 100 })

  draft.edit({ body: 'mine' })
  stored = note('a', 'Title', { revision: 2, body: 'theirs' })
  await vi.advanceTimersByTimeAsync(100)
  expect(stored.body).toBe('theirs')
  current.value = stored
  await nextTick()
  await vi.advanceTimersByTimeAsync(500)

  expect(draft.body.value).toBe('theirs')
  expect(stored.body).toBe('theirs')
})

test('never merges the previous note edits into the next one', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const current = ref<Note | null>(note('a'))
  const draft = useNoteDraft(current, save, { delay: 100 })

  draft.edit({ title: 'For a' })
  current.value = note('b')
  draft.edit({ body: 'For b' })
  await vi.advanceTimersByTimeAsync(100)

  expect(save).toHaveBeenCalledWith('a', { title: 'For a' }, expect.anything())
  expect(save).toHaveBeenCalledWith('b', { body: 'For b' }, expect.anything())
  expect(save).toHaveBeenCalledTimes(2)
})

test('tells when every edit is saved', async () => {
  let finish!: (stored: boolean) => void
  const save = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)))
  const draft = useNoteDraft(ref<Note | null>(note('a')), save, { delay: 100 })
  expect(draft.saved.value).toBe(true)

  draft.edit({ body: 'typed' })
  expect(draft.saved.value).toBe(false)
  await vi.advanceTimersByTimeAsync(100)
  expect(save).toHaveBeenCalledOnce()
  expect(draft.saved.value).toBe(false)
  finish(true)
  await vi.advanceTimersByTimeAsync(0)

  expect(draft.saved.value).toBe(true)
})

test('keeps a copy of the edits when their save is refused after another note opened', async () => {
  const keepCopy = vi.fn().mockResolvedValue(undefined)
  const current = ref<Note | null>(note('a', 'Old', { body: 'Text' }))
  const draft = useNoteDraft(current, vi.fn().mockResolvedValue(false), { delay: 100, keepCopy })

  draft.edit({ title: 'Typed' })
  current.value = note('b', 'Other')
  await nextTick()
  await vi.advanceTimersByTimeAsync(500)

  expect(keepCopy).toHaveBeenCalledExactlyOnceWith('a', { title: 'Typed', body: 'Text' })
  expect(draft.title.value).toBe('Other')
  expect(draft.saved.value).toBe(true)
})

test('keeps a copy of the edits when their save is refused after the editor closed', async () => {
  const save = vi.fn().mockResolvedValue(false)
  const keepCopy = vi.fn().mockResolvedValue(undefined)
  const scope = effectScope()
  const draft = scope.run(() =>
    useNoteDraft(ref<Note | null>(note('a', 'Old')), save, { delay: 100, keepCopy })
  )

  draft?.edit({ body: 'Last words' })
  scope.stop()
  await vi.advanceTimersByTimeAsync(500)

  expect(save).toHaveBeenCalledOnce()
  expect(keepCopy).toHaveBeenCalledExactlyOnceWith('a', { title: 'Old', body: 'Last words' })
})
