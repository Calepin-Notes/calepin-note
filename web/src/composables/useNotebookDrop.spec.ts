import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { eventually } from '@/test/library'
import { dragTypes } from '@/helpers/drag'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useNotebookDrop } from './useNotebookDrop'

let inboxId: string
let workId: string
let lifeId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  const notebooks = useNotebooksStore()
  workId = (await notebooks.create({ name: 'Work', parentId: null })).id
  lifeId = (await notebooks.create({ name: 'Life', parentId: null })).id
  await eventually(() => expect(notebooks.all).toHaveLength(3))
})
afterEach(cleanUpLibraryTest)

interface FakeDrag {
  data?: Record<string, string>
  /** Pointer position inside a 40px-high row. */
  offsetY?: number
}

/**
 * DragEvent-like object: dataTransfer with getData/setData/types and a row
 * at the top of the page, 40px high.
 */
function dragEvent({ data = {}, offsetY = 20 }: FakeDrag = {}) {
  const store = { ...data }
  return {
    clientY: offsetY,
    currentTarget: { getBoundingClientRect: () => ({ top: 0, height: 40 }) },
    dataTransfer: {
      types: Object.keys(store),
      effectAllowed: 'none',
      dropEffect: 'none',
      getData: (type: string) => store[type] ?? '',
      setData: vi.fn((type: string, value: string) => {
        store[type] = value
      }),
    },
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
  }
}

function asDrag(event: ReturnType<typeof dragEvent>): DragEvent {
  return event as unknown as DragEvent
}

function dropOn(id: string) {
  return withSetup(() => useNotebookDrop(() => id)).result
}

test('dragstart carries the notebook id', () => {
  const drop = dropOn(workId)
  const event = dragEvent()

  drop.onDragStart(asDrag(event))

  expect(event.dataTransfer.setData).toHaveBeenCalledWith(dragTypes.notebook, JSON.stringify([workId]))
  expect(event.dataTransfer.effectAllowed).toBe('copyMove')
  expect(event.stopPropagation).toHaveBeenCalled()
})

test('dragstart drops the notebook name and id as plain text for other apps', () => {
  const drop = dropOn(workId)
  const event = dragEvent()

  drop.onDragStart(asDrag(event))

  expect(event.dataTransfer.setData).toHaveBeenCalledWith('text/plain', `Work (notebook ${workId})`)
})

test('dragstart of an unknown notebook carries its id but no plain text', () => {
  const drop = dropOn('missing')
  const event = dragEvent()

  drop.onDragStart(asDrag(event))

  expect(event.dataTransfer.setData).toHaveBeenCalledExactlyOnceWith(dragTypes.notebook, JSON.stringify(['missing']))
})

test('dragover ignores drags from outside the app', () => {
  const drop = dropOn(workId)
  const event = dragEvent({ data: { 'text/plain': 'hello' } })

  drop.onDragOver(asDrag(event))

  expect(drop.zone.value).toBeNull()
  expect(event.preventDefault).not.toHaveBeenCalled()
})

test('dragover with notes moves them, though their drag also allows a copy', () => {
  const drop = dropOn(workId)
  const event = dragEvent({ data: { [dragTypes.notes]: '[]' } })

  drop.onDragOver(asDrag(event))

  expect(event.dataTransfer.dropEffect).toBe('move')
})

test('dragover with notes always targets inside', () => {
  const drop = dropOn(workId)

  drop.onDragOver(asDrag(dragEvent({ data: { [dragTypes.notes]: '[]' }, offsetY: 2 })))

  expect(drop.zone.value).toBe('inside')
})

test.each([
  [2, 'before'],
  [20, 'inside'],
  [38, 'after'],
] as const)('dragover with a notebook at %ipx targets %s', (offsetY, zone) => {
  const drop = dropOn(workId)

  drop.onDragOver(asDrag(dragEvent({ data: { [dragTypes.notebook]: '[]' }, offsetY })))

  expect(drop.zone.value).toBe(zone)
})

test('dragleave clears the zone', () => {
  const drop = dropOn(workId)
  drop.onDragOver(asDrag(dragEvent({ data: { [dragTypes.notes]: '[]' } })))

  drop.onDragLeave()

  expect(drop.zone.value).toBeNull()
})

test('dropping notes moves them into the notebook', async () => {
  const notes = useNotesStore()
  const ids = [(await notes.create(inboxId)).id, (await notes.create(inboxId)).id]
  const drop = dropOn(workId)
  const event = dragEvent({ data: { [dragTypes.notes]: JSON.stringify(ids) } })
  drop.onDragOver(asDrag(event))

  await drop.onDrop(asDrag(event))

  await eventually(() => expect(ids.map((id) => notes.byId.get(id)?.notebook_id)).toEqual([workId, workId]))
  expect(drop.zone.value).toBeNull()
})

test('dropping a notebook in the middle nests it', async () => {
  const notebooks = useNotebooksStore()
  const drop = dropOn(workId)
  const event = dragEvent({ data: { [dragTypes.notebook]: JSON.stringify([lifeId]) }, offsetY: 20 })
  drop.onDragOver(asDrag(event))

  await drop.onDrop(asDrag(event))

  await eventually(() => expect(notebooks.byId.get(lifeId)?.parent_id).toBe(workId))
})

test('dropping a notebook on the top edge puts it before the target', async () => {
  const notebooks = useNotebooksStore()
  const drop = dropOn(workId)
  const event = dragEvent({ data: { [dragTypes.notebook]: JSON.stringify([lifeId]) }, offsetY: 2 })
  drop.onDragOver(asDrag(event))

  await drop.onDrop(asDrag(event))

  await eventually(() => {
    const work = notebooks.byId.get(workId)
    const life = notebooks.byId.get(lifeId)
    expect(life?.parent_id).toBeNull()
    expect(life?.position).toBeLessThan(work?.position ?? 0)
  })
})

test('dropping a notebook on itself changes nothing', async () => {
  const notebooks = useNotebooksStore()
  const before = notebooks.byId.get(workId)
  const drop = dropOn(workId)
  const event = dragEvent({ data: { [dragTypes.notebook]: JSON.stringify([workId]) } })

  await drop.onDrop(asDrag(event))

  expect(notebooks.byId.get(workId)).toEqual(before)
})

test('dropping a notebook into its own subnotebook changes nothing', async () => {
  const notebooks = useNotebooksStore()
  const childId = (await notebooks.create({ name: 'Child', parentId: workId })).id
  await eventually(() => expect(notebooks.byId.has(childId)).toBe(true))
  const drop = dropOn(childId)
  const event = dragEvent({ data: { [dragTypes.notebook]: JSON.stringify([workId]) } })

  await drop.onDrop(asDrag(event))

  expect(notebooks.byId.get(workId)?.parent_id).toBeNull()
})

test('a drop without data transfer is ignored', async () => {
  const drop = dropOn(workId)
  const event = { ...dragEvent(), dataTransfer: null }

  await drop.onDrop(event as unknown as DragEvent)

  expect(event.preventDefault).not.toHaveBeenCalled()
})

test('a drop with malformed data is ignored', async () => {
  const notes = useNotesStore()
  const noteId = (await notes.create(inboxId)).id
  const drop = dropOn(workId)

  await drop.onDrop(asDrag(dragEvent({ data: { [dragTypes.notes]: 'not json' } })))

  await eventually(() => expect(notes.byId.get(noteId)?.notebook_id).toBe(inboxId))
})
