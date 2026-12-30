import { beforeEach, expect, test, vi } from 'vitest'
import { dragEvent, fileTransfer } from '@/test/file_drag'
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
