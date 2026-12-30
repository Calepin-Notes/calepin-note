import { afterEach, beforeEach, expect, test } from 'vitest'
import { dragEvent, fileTransfer } from '@/test/file_drag'
import { carriesFiles, guardFileDrops } from './file_drag'

let release: () => void
beforeEach(() => {
  release = guardFileDrops(window)
})
afterEach(() => {
  release()
  document.body.innerHTML = ''
})

const files = () => fileTransfer({ 'a.md': new File([''], 'a.md') })
const text = () => ({ types: ['text/plain'], dropEffect: 'none' }) as unknown as DataTransfer

function send(type: string, transfer: DataTransfer, target: EventTarget = document.body): DragEvent {
  const event = dragEvent(type, transfer)
  target.dispatchEvent(event)
  return event
}

test('tells files of the computer from other drags', () => {
  expect(carriesFiles(dragEvent('drop', files()))).toBe(true)
  expect(carriesFiles(dragEvent('drop', text()))).toBe(false)
  expect(carriesFiles(dragEvent('drop', null))).toBe(false)
})

test('keeps the browser from opening files dropped where nothing takes them', () => {
  expect(send('dragover', files()).defaultPrevented).toBe(true)
  expect(send('drop', files()).defaultPrevented).toBe(true)
})

test('leaves drags without files alone', () => {
  expect(send('dragover', text()).defaultPrevented).toBe(false)
  expect(send('drop', text()).defaultPrevented).toBe(false)
})

test('does not refuse files a place already accepts', () => {
  document.body.addEventListener(
    'dragover',
    (event) => {
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    },
    { once: true }
  )

  const event = send('dragover', files())

  expect(event.dataTransfer?.dropEffect).toBe('copy')
})

test('lets files be dragged over the note editor', () => {
  const editor = document.createElement('div')
  // The test DOM does not compute `isContentEditable`.
  Object.defineProperty(editor, 'isContentEditable', { value: true })
  document.body.append(editor)

  expect(send('dragover', files(), editor).defaultPrevented).toBe(false)
  expect(send('drop', files(), editor).defaultPrevented).toBe(true)
})

test('stops guarding once released', () => {
  release()

  expect(send('drop', files()).defaultPrevented).toBe(false)
})
