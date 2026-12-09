import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { eventually } from '@/test/library'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotebookReorder } from './useNotebookReorder'

let inboxId: string
let workId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  const notebooks = useNotebooksStore()
  workId = (await notebooks.create({ name: 'Work', parentId: null })).id
  await eventually(() => expect(notebooks.all).toHaveLength(2))
})
afterEach(cleanUpLibraryTest)

test('moves a notebook, then focuses it and announces its new place', async () => {
  const focus = vi.fn()
  const { result } = withSetup(() => useNotebookReorder(focus))

  await result.step(workId, -1)

  await eventually(() => expect(focus).toHaveBeenCalledWith(workId))
  expect(result.announcement.value).toBe('Work moved to position 1 of 2')
})

test('does nothing past the end of the siblings', async () => {
  const focus = vi.fn()
  const notebooks = useNotebooksStore()
  const before = notebooks.byId.get(inboxId)?.position
  const { result } = withSetup(() => useNotebookReorder(focus))

  await result.step(inboxId, -1)

  expect(notebooks.byId.get(inboxId)?.position).toBe(before)
  expect(focus).not.toHaveBeenCalled()
  expect(result.announcement.value).toBe('')
})
