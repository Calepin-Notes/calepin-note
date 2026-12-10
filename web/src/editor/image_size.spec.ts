import { afterEach, expect, test } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { editorLabelsFacet, type EditorLabels } from './facets'
import { imageSizeActions, setImageSize } from './image_size'

const id = '0190c0de-0000-7000-8000-000000000001'
const labels = {
  image: { size: 'Size', small: 'Small', medium: 'Medium', large: 'Large', original: 'Original' },
} as EditorLabels

let view: EditorView | null = null
afterEach(() => {
  view?.destroy()
  view = null
  document.body.innerHTML = ''
})

function editor(doc: string, cursor: number, readOnly = false): EditorView {
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: { anchor: cursor },
      extensions: [editorLabelsFacet.of(labels), imageSizeActions(), EditorState.readOnly.of(readOnly)],
    }),
  })
  return view
}

const line = `![w:160 cat](attachment:${id})`

test('shows the size choices while the cursor is in an attachment image', () => {
  editor(line, 5)

  const group = document.querySelector('[data-testid="image-size"]')
  expect(group?.getAttribute('aria-label')).toBe('Size')
  expect(
    [...document.querySelectorAll('[data-testid="image-size"] button')].map((b) => b.textContent)
  ).toEqual(['Small', 'Medium', 'Large', 'Original'])
})

test('marks the current size as pressed', () => {
  editor(line, 5)

  const pressed = [...document.querySelectorAll('[data-testid="image-size"] button')].map((b) =>
    b.getAttribute('aria-pressed')
  )
  expect(pressed).toEqual(['true', 'false', 'false', 'false'])
})

test('shows nothing outside an image, with a selection, or in a read-only note', () => {
  editor(`${line} text`, line.length + 3)
  expect(document.querySelector('[data-testid="image-size"]')).toBeNull()
  view?.destroy()
  const selected = editor(line, 5)
  selected.dispatch({ selection: { anchor: 2, head: 6 } })
  expect(document.querySelector('[data-testid="image-size"]')).toBeNull()
  view?.destroy()
  editor(line, 5, true)
  expect(document.querySelector('[data-testid="image-size"]')).toBeNull()
})

test('clicking a size rewrites the alt text and keeps the caption', () => {
  const target = editor(line, 5)

  document.querySelector<HTMLButtonElement>('[data-choice="large"]')?.click()

  expect(target.state.doc.toString()).toBe(`![w:640 cat](attachment:${id})`)
})

test('the original size removes the sizing', () => {
  const target = editor(line, 5)

  document.querySelector<HTMLButtonElement>('[data-choice="original"]')?.click()

  expect(target.state.doc.toString()).toBe(`![cat](attachment:${id})`)
})

test('setImageSize does nothing away from an image', () => {
  const target = editor('plain text', 3)

  expect(setImageSize(target, 'small')).toBe(false)
  expect(target.state.doc.toString()).toBe('plain text')
})

test('keeps the size of other images on the line untouched', () => {
  const two = `![a](attachment:${id}) ![b](attachment:${id})`
  const target = editor(two, two.length - 3)

  setImageSize(target, 'medium')

  expect(target.state.doc.toString()).toBe(`![a](attachment:${id}) ![w:320 b](attachment:${id})`)
})
