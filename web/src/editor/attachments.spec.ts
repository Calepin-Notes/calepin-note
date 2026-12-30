import { afterEach, expect, test, vi } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { desktopFileDrop } from '@/helpers/desktop_file_drop'
import { dragEvent, fakeFileDrop, hiddenFileTransfer } from '@/test/file_drag'
import {
  addImages,
  attachableFilesOf,
  imageFilesOf,
  imageInserterFacet,
  imageTransfer,
  insertReferences,
  isFileOnlyPaste,
  pickImages,
  referenceInsertion,
  type ImageInserter,
} from './attachments'

vi.mock('@/helpers/desktop_file_drop', async (original) => ({
  ...(await original<object>()),
  desktopFileDrop: vi.fn(() => null),
}))

const png = new File(['x'], 'cat.png', { type: 'image/png' })
const text = new File(['x'], 'a.txt', { type: 'text/plain' })

let view: EditorView | null = null
afterEach(() => {
  view?.destroy()
  view = null
  document.body.innerHTML = ''
})

function editor(doc: string, inserter: ImageInserter | null, extra: { readOnly?: boolean } = {}): EditorView {
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: { anchor: doc.length },
      extensions: [
        imageTransfer,
        inserter ? imageInserterFacet.of(inserter) : [],
        EditorState.readOnly.of(extra.readOnly ?? false),
      ],
    }),
  })
  return view
}

function clipboardEvent(type: string, files: File[], types: string[] = []): Event {
  const event = new Event(type, { bubbles: true, cancelable: true })
  const transfer = { files, types, getData: () => '' }
  Object.defineProperty(event, type === 'paste' ? 'clipboardData' : 'dataTransfer', { value: transfer })
  return event
}

test('keeps only the image files of a transfer', () => {
  expect(imageFilesOf([png, text])).toEqual([png])
  expect(imageFilesOf(null)).toEqual([])
  expect(imageFilesOf(undefined)).toEqual([])
})

test('writes references on an empty line without extra breaks', () => {
  const state = EditorState.create({ doc: '' })

  expect(referenceInsertion(state, 0, ['![a](attachment:1)'])).toEqual({
    from: 0,
    insert: '![a](attachment:1)',
    cursor: 18,
  })
})

test('moves references to their own paragraph when text surrounds the cursor', () => {
  const state = EditorState.create({ doc: 'before after' })

  const result = referenceInsertion(state, 7, ['![a](x)', '![b](y)'])

  expect(result.insert).toBe('\n\n![a](x)\n\n![b](y)\n\n')
  expect(result.cursor).toBe(7 + result.insert.length)
})

test('inserts references at the cursor and moves the cursor after them', () => {
  const target = editor('text', null)
  target.dispatch({ selection: { anchor: 4 } })

  insertReferences(target, ['![a](x)'])

  expect(target.state.doc.toString()).toBe('text\n\n![a](x)')
  expect(target.state.selection.main.head).toBe(target.state.doc.length)
})

test('inserts nothing in a read-only editor or without references', () => {
  const target = editor('text', null, { readOnly: true })

  insertReferences(target, ['![a](x)'])
  insertReferences(editor('text', null), [])

  expect(target.state.doc.toString()).toBe('text')
})

test('pasting an image file hands it to the inserter and writes the reference', async () => {
  const inserter = vi.fn(async () => ['![cat](attachment:1)'])
  const target = editor('', inserter)
  const event = clipboardEvent('paste', [png])

  target.contentDOM.dispatchEvent(event)

  expect(event.defaultPrevented).toBe(true)
  expect(inserter).toHaveBeenCalledWith([png])
  await vi.waitFor(() => expect(target.state.doc.toString()).toBe('![cat](attachment:1)'))
})

test('a paste with text beside the image is left to CodeMirror', () => {
  const inserter = vi.fn(async () => [])
  const event = clipboardEvent('paste', [png], ['Files', 'text/plain', 'text/html'])

  editor('', inserter).contentDOM.dispatchEvent(event)

  expect(inserter).not.toHaveBeenCalled()
})

test('a paste of files only is taken over', () => {
  expect(isFileOnlyPaste({ types: ['Files'] })).toBe(true)
  expect(isFileOnlyPaste({ types: ['Files', 'text/plain'] })).toBe(false)
  expect(isFileOnlyPaste(null)).toBe(true)
})

test('pasting text is left to CodeMirror', () => {
  const inserter = vi.fn(async () => [])
  const target = editor('', inserter)
  const event = clipboardEvent('paste', [])

  target.contentDOM.dispatchEvent(event)

  expect(inserter).not.toHaveBeenCalled()
})

test('pasting only a file that is not an image hands it over so the app can say so', () => {
  const inserter = vi.fn(async () => [])
  const event = clipboardEvent('paste', [text], ['Files'])

  editor('', inserter).contentDOM.dispatchEvent(event)

  expect(event.defaultPrevented).toBe(true)
  expect(inserter).toHaveBeenCalledWith([text])
})

test('a non-image file pasted beside text is left to CodeMirror', () => {
  const inserter = vi.fn(async () => [])
  const event = clipboardEvent('paste', [text], ['Files', 'text/plain'])

  editor('', inserter).contentDOM.dispatchEvent(event)

  expect(inserter).not.toHaveBeenCalled()
})

test('keeps the images of a transfer, or every file when it has none', () => {
  expect(attachableFilesOf([png, text])).toEqual([png])
  expect(attachableFilesOf([text])).toEqual([text])
  expect(attachableFilesOf(null)).toEqual([])
})

test('the references of a drop follow the edits made while the files are prepared', async () => {
  let release: (references: string[]) => void = () => undefined
  const inserter: ImageInserter = () => new Promise((resolve) => (release = resolve))
  const target = editor('first\n\nsecond', inserter)
  const dropped = addImages(target, [png], 7)

  target.dispatch({ changes: { from: 0, insert: 'XXXX' } })
  release(['![a](attachment:1)'])
  await dropped

  expect(target.state.doc.toString()).toBe('XXXXfirst\n\n![a](attachment:1)\n\nsecond')
})

test('does not take over the paste without an inserter, or when read-only', () => {
  const inserter = vi.fn(async () => ['![a](x)'])
  const withoutInserter = editor('', null)
  withoutInserter.contentDOM.dispatchEvent(clipboardEvent('paste', [png]))
  const readOnly = editor('', inserter, { readOnly: true })
  readOnly.contentDOM.dispatchEvent(clipboardEvent('paste', [png]))

  expect(inserter).not.toHaveBeenCalled()
  expect(withoutInserter.state.doc.toString()).toBe('')
  expect(readOnly.state.doc.toString()).toBe('')
})

test('dropping an image file stores it and writes the reference', async () => {
  const inserter = vi.fn(async () => ['![cat](attachment:1)'])
  const target = editor('', inserter)
  const event = clipboardEvent('drop', [png])

  target.contentDOM.dispatchEvent(event)

  expect(event.defaultPrevented).toBe(true)
  await vi.waitFor(() => expect(target.state.doc.toString()).toContain('![cat](attachment:1)'))
})

test('dropping an image the browser hides reads it through the native side', async () => {
  vi.mocked(desktopFileDrop).mockReturnValue(fakeFileDrop({ 'cat.png': 'pixels' }))
  const inserter = vi.fn<ImageInserter>(async () => ['![cat](attachment:1)'])
  const target = editor('', inserter)
  const event = dragEvent('drop', hiddenFileTransfer())

  target.contentDOM.dispatchEvent(event)

  expect(event.defaultPrevented).toBe(true)
  await vi.waitFor(() => expect(target.state.doc.toString()).toContain('![cat](attachment:1)'))
  expect(inserter.mock.calls[0]?.[0]).toMatchObject([{ name: 'cat.png', type: 'image/png' }])
})

test('a web link is not asked to the native side, nor a drop on a read-only note', () => {
  const native = fakeFileDrop({ 'cat.png': 'pixels' })
  vi.mocked(desktopFileDrop).mockReturnValue(native)
  const inserter = vi.fn(async () => [])

  editor('', inserter).contentDOM.dispatchEvent(dragEvent('drop', hiddenFileTransfer('https://example.test/')))
  editor('', inserter, { readOnly: true }).contentDOM.dispatchEvent(dragEvent('drop', hiddenFileTransfer()))

  expect(native.take).not.toHaveBeenCalled()
  expect(inserter).not.toHaveBeenCalled()
})

test('writes nothing when no file could be read', async () => {
  const inserter = vi.fn(async () => ['![a](x)'])
  const target = editor('text', inserter)

  expect(await addImages(target, Promise.resolve([]), 0)).toBe(true)

  expect(inserter).not.toHaveBeenCalled()
  expect(target.state.doc.toString()).toBe('text')
})

test('addImages reports whether the editor can take images', async () => {
  expect(await addImages(editor('', null), [png])).toBe(false)
  expect(
    await addImages(
      editor('', async () => ['![a](x)']),
      []
    )
  ).toBe(false)
  expect(
    await addImages(
      editor('', async () => ['![a](x)']),
      [png]
    )
  ).toBe(true)
})

test('the file picker resolves to the chosen images', async () => {
  const input = document.createElement('input')
  const create = vi.spyOn(document, 'createElement').mockReturnValue(input)
  vi.spyOn(input, 'click').mockImplementation(() => undefined)
  Object.defineProperty(input, 'files', { value: [png, text] })

  const picked = pickImages()
  input.dispatchEvent(new Event('change'))

  expect(await picked).toEqual([png])
  create.mockRestore()
})

test('the file picker hands over a non-image file when no image is chosen', async () => {
  const input = document.createElement('input')
  const create = vi.spyOn(document, 'createElement').mockReturnValue(input)
  vi.spyOn(input, 'click').mockImplementation(() => undefined)
  Object.defineProperty(input, 'files', { value: [text] })

  const picked = pickImages()
  input.dispatchEvent(new Event('change'))

  expect(await picked).toEqual([text])
  create.mockRestore()
})

test('the file picker is configured for images', async () => {
  const input = document.createElement('input')
  const create = vi.spyOn(document, 'createElement').mockReturnValue(input)
  const click = vi.spyOn(input, 'click').mockImplementation(() => undefined)
  Object.defineProperty(input, 'files', { value: [png] })
  const picked = pickImages()
  input.dispatchEvent(new Event('change'))
  await picked
  expect(input.accept).toBe('image/*')
  expect(input.multiple).toBe(true)
  expect(click).toHaveBeenCalled()
  expect(input.isConnected).toBe(false)
  create.mockRestore()
})

test('the file picker resolves to nothing when cancelled', async () => {
  const input = document.createElement('input')
  const create = vi.spyOn(document, 'createElement').mockReturnValue(input)
  vi.spyOn(input, 'click').mockImplementation(() => undefined)

  const picked = pickImages()
  input.dispatchEvent(new Event('cancel'))

  expect(await picked).toEqual([])
  create.mockRestore()
})

test('the file picker resolves to nothing, and cleans up, when it cannot open', async () => {
  const input = document.createElement('input')
  const create = vi.spyOn(document, 'createElement').mockReturnValue(input)
  vi.spyOn(input, 'click').mockImplementation(() => {
    throw new Error('blocked')
  })

  expect(await pickImages()).toEqual([])
  expect(input.isConnected).toBe(false)
  create.mockRestore()
})
