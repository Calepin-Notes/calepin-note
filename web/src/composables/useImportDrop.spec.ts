import { beforeEach, expect, test, vi } from 'vitest'
import { dragEvent, fakeFileDrop, fileTransfer, hiddenFileTransfer } from '@/test/file_drag'
import type { DroppedItem } from '@/import/dropped_files'
import { useImportDrop } from './useImportDrop'

let busy: boolean
let take: ReturnType<typeof vi.fn<(items: Promise<DroppedItem[]>) => void>>
let drop: ReturnType<typeof useImportDrop>
beforeEach(() => {
  busy = false
  take = vi.fn()
  drop = useImportDrop({ busy: () => busy, take })
})

const files = () => fileTransfer({ 'a.md': new File(['Text'], 'a.md') })

/** Leaves the zone for `to`. */
function leave(to: Node | null, zone: HTMLElement): void {
  const event = dragEvent('dragleave', files())
  Object.defineProperty(event, 'currentTarget', { value: zone })
  Object.assign(event, { relatedTarget: to })
  drop.onDragLeave(event)
}

test('accepts files held over the zone, as a copy', () => {
  const event = dragEvent('dragover', files())

  drop.onDragOver(event)

  expect(event.defaultPrevented).toBe(true)
  expect(event.dataTransfer?.dropEffect).toBe('copy')
  expect(drop.over.value).toBe(true)
})

test('hands the dropped files over and leaves the held state', async () => {
  drop.onDragOver(dragEvent('dragover', files()))

  drop.onDrop(dragEvent('drop', files()))

  expect(drop.over.value).toBe(false)
  expect(await take.mock.calls[0]?.[0]).toMatchObject([{ path: 'a.md' }])
})

test('stays held over a button of the zone, and ends outside', () => {
  const zone = document.createElement('div')
  const button = zone.appendChild(document.createElement('button'))
  drop.onDragOver(dragEvent('dragover', files()))

  leave(button, zone)
  expect(drop.over.value).toBe(true)
  leave(document.body, zone)
  expect(drop.over.value).toBe(false)
})

test('takes nothing while an import runs', () => {
  busy = true

  drop.onDragOver(dragEvent('dragover', files()))
  drop.onDrop(dragEvent('drop', files()))

  expect(drop.over.value).toBe(false)
  expect(take).not.toHaveBeenCalled()
})

test('ignores a dragged note or text', () => {
  const event = dragEvent('drop', { types: ['text/plain'], items: [] } as unknown as DataTransfer)

  drop.onDrop(event)

  expect(event.defaultPrevented).toBe(false)
  expect(take).not.toHaveBeenCalled()
})

test('takes the files WebKitGTK hides through the native side', async () => {
  const native = fakeFileDrop({ 'a.md': 'Text' })
  drop = useImportDrop({ busy: () => busy, take, native })
  const over = dragEvent('dragover', hiddenFileTransfer())
  const event = dragEvent('drop', hiddenFileTransfer())

  drop.onDragOver(over)
  expect(drop.over.value).toBe(true)
  drop.onDrop(event)

  expect([over.defaultPrevented, event.defaultPrevented]).toEqual([true, true])
  expect(await take.mock.calls[0]?.[0]).toMatchObject([{ path: 'a.md', stripRoot: false }])
})

test('leaves a web link alone, the native side included', () => {
  const native = fakeFileDrop({})
  drop = useImportDrop({ busy: () => busy, take, native })
  const event = dragEvent('drop', hiddenFileTransfer('https://example.test/'))

  drop.onDrop(event)

  expect(event.defaultPrevented).toBe(false)
  expect(native.take).not.toHaveBeenCalled()
  expect(take).not.toHaveBeenCalled()
})

test('ignores a list of addresses where the browser gives the files itself', () => {
  const event = dragEvent('dragover', hiddenFileTransfer())

  drop.onDragOver(event)
  drop.onDrop(dragEvent('drop', hiddenFileTransfer()))

  expect(event.defaultPrevented).toBe(false)
  expect(take).not.toHaveBeenCalled()
})
