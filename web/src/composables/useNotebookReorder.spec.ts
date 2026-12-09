import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { eventually } from '@/test/library'
import { buildTree, siblingRank } from '@/helpers/notebook_tree'
import { useNotebooksStore } from '@/stores/notebooks'
import { pendingMoveTimeout, useNotebookReorder } from './useNotebookReorder'

let inboxId: string
let workId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  const notebooks = useNotebooksStore()
  workId = (await notebooks.create({ name: 'Work', parentId: null })).id
  await eventually(() => expect(notebooks.all).toHaveLength(2))
})
afterEach(cleanUpLibraryTest)

/** The whole tree, as the sidebar shows it outside a workspace. */
const wholeTree = () => buildTree(useNotebooksStore().all)

test('moves a notebook, then focuses it and announces its new place', async () => {
  const focus = vi.fn()
  const { result } = withSetup(() => useNotebookReorder(focus, wholeTree))

  await result.step(workId, -1)

  await eventually(() => expect(focus).toHaveBeenCalledWith(workId))
  expect(result.announcement.value).toBe('Work moved to position 1 of 2')
})

test('does nothing past the end of the siblings', async () => {
  const focus = vi.fn()
  const notebooks = useNotebooksStore()
  const before = notebooks.byId.get(inboxId)?.position
  const { result } = withSetup(() => useNotebookReorder(focus, wholeTree))

  await result.step(inboxId, -1)

  expect(notebooks.byId.get(inboxId)?.position).toBe(before)
  expect(focus).not.toHaveBeenCalled()
  expect(result.announcement.value).toBe('')
})

test('does not move a workspace root among the siblings its view hides', async () => {
  const focus = vi.fn()
  const notebooks = useNotebooksStore()
  const moveStep = vi.spyOn(notebooks, 'moveStep')
  const { result } = withSetup(() => useNotebookReorder(focus, () => buildTree(notebooks.all, workId)))

  await result.step(workId, -1)

  expect(moveStep).not.toHaveBeenCalled()
})

test('forgets a move whose order never changed once the list was seen again', async () => {
  const focus = vi.fn()
  const notebooks = useNotebooksStore()
  // The move lands, then a concurrent change puts the order back at once.
  vi.spyOn(notebooks, 'moveStep').mockResolvedValueOnce(true)
  const { result } = withSetup(() => useNotebookReorder(focus, wholeTree))
  await result.step(workId, -1)
  await notebooks.update(inboxId, { name: 'Inbox renamed' })
  await eventually(() => expect(notebooks.byId.get(inboxId)?.name).toBe('Inbox renamed'))
  await nextTick()

  await notebooks.moveStep(workId, -1)
  await eventually(() => expect(siblingRank(notebooks.all, workId)?.position).toBe(1))
  await nextTick()

  expect(focus).not.toHaveBeenCalled()
  expect(result.announcement.value).toBe('')
})

test('forgets a move whose order never changed after a short while', async () => {
  const focus = vi.fn()
  const notebooks = useNotebooksStore()
  vi.spyOn(notebooks, 'moveStep').mockResolvedValueOnce(true)
  const { result } = withSetup(() => useNotebookReorder(focus, wholeTree))
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    await result.step(workId, -1)
    vi.advanceTimersByTime(pendingMoveTimeout)
  } finally {
    vi.useRealTimers()
  }

  await notebooks.moveStep(workId, -1)
  await eventually(() => expect(siblingRank(notebooks.all, workId)?.position).toBe(1))
  await nextTick()

  expect(focus).not.toHaveBeenCalled()
})
