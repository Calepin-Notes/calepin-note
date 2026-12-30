import { afterEach, beforeEach, expect, test } from 'vitest'
import { dragEvent, fileTransfer, hiddenFileTransfer } from '@/test/file_drag'
import { carriesFiles, dropsHiddenFiles, guardFileDrops, mayHideFiles } from './file_drag'

let release: () => void
beforeEach(() => {
  release = guardFileDrops(window)
})
afterEach(() => {
  release()
  document.body.innerHTML = ''
})

const files = () => fileTransfer({ 'a.md': new File([''], 'a.md') })
/** A file as WebKitGTK gives it to the page (desktop app on Linux): a link, no `Files`. */
const fileAsLink = () =>
  ({ types: ['text/uri-list', 'text/html'], dropEffect: 'none' }) as unknown as DataTransfer
const link = () =>
  ({ types: ['text/uri-list', 'text/html', 'text/plain'], dropEffect: 'none' }) as unknown as DataTransfer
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

test('tells the files WebKitGTK hides from a web link, on the drop only', () => {
  const link = 'https://example.test/'

  expect(mayHideFiles(dragEvent('dragover', hiddenFileTransfer()))).toBe(true)
  expect(mayHideFiles(dragEvent('dragover', files()))).toBe(false)
  expect(mayHideFiles(dragEvent('dragover', text()))).toBe(false)
  expect(dropsHiddenFiles(dragEvent('drop', hiddenFileTransfer()))).toBe(true)
  expect(dropsHiddenFiles(dragEvent('drop', hiddenFileTransfer(link)))).toBe(false)
  expect(dropsHiddenFiles(dragEvent('drop', files()))).toBe(false)
})

test('keeps the browser from opening files dropped where nothing takes them', () => {
  expect(send('dragover', files()).defaultPrevented).toBe(true)
  expect(send('drop', files()).defaultPrevented).toBe(true)
})

test.each([
  ['a file given as a link', fileAsLink],
  ['a link', link],
])('keeps the browser from opening %s dropped where nothing takes it', (_name, transfer) => {
  const over = send('dragover', transfer())

  expect(over.defaultPrevented).toBe(true)
  expect(over.dataTransfer?.dropEffect).toBe('none')
  expect(send('drop', transfer()).defaultPrevented).toBe(true)
})

test('lets a link be dropped as text in a field, not a file given as a link', () => {
  const field = document.createElement('input')
  document.body.append(field)

  expect(send('dragover', link(), field).defaultPrevented).toBe(false)
  expect(send('drop', link(), field).defaultPrevented).toBe(false)
  expect(send('drop', fileAsLink(), field).defaultPrevented).toBe(true)
})

test('leaves drags without files nor links alone', () => {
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
  expect(send('drop', fileAsLink(), editor).defaultPrevented).toBe(true)
  expect(send('drop', link(), editor).defaultPrevented).toBe(false)
})

test('stops guarding once released', () => {
  release()

  expect(send('drop', files()).defaultPrevented).toBe(false)
})
