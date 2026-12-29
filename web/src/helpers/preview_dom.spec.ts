import { afterEach, expect, test, vi } from 'vitest'
import { noteLinkPrefix } from './note_links'
import { anchorElement, codeOfCopyButton, copyCodeBlock, makeSharedBodyStatic } from './preview_dom'

const slug = 'AAAAAAAAAAAAAAAAAAAAAA'
const id = '0190c0de-0000-7000-8000-00000000000a'

function fragment(html: string): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = html
  return root
}

afterEach(() => vi.unstubAllGlobals())

const codeBlock =
  '<figure class="code-block"><button data-action="copy-code">Copy</button><pre><code>let a = 1</code></pre></figure>'

test('reads the code of the block a copy button belongs to', () => {
  const root = fragment(codeBlock)

  expect(codeOfCopyButton(root.querySelector('button') as HTMLElement)).toBe('let a = 1')
})

test('a copy button outside a code block has no code', () => {
  expect(codeOfCopyButton(fragment('<button>Copy</button>').querySelector('button') as HTMLElement)).toBe('')
})

test('copies the code and marks the button', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const button = fragment(codeBlock).querySelector('button') as HTMLElement

  const copied = await copyCodeBlock(button, 'Copied')

  expect(copied).toBe(true)
  expect(writeText).toHaveBeenCalledWith('let a = 1')
  expect(button.dataset.copied).toBe('true')
  expect(button.title).toBe('Copied')
})

test('leaves the button alone when the clipboard refuses or is missing', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
  const button = fragment(codeBlock).querySelector('button') as HTMLElement

  const refused = await copyCodeBlock(button, 'Copied')
  vi.stubGlobal('navigator', {})
  const missing = await copyCodeBlock(button, 'Copied')

  expect(refused).toBe(false)
  expect(missing).toBe(false)
  expect(button.dataset.copied).toBeUndefined()
})

test('loads attachment images from the public route of the link, as plain images', () => {
  const root = fragment(
    `<p><img class="attachment-image" data-attachment-id="${id}" data-action="open-image" role="button" tabindex="0" alt="Plan" aria-label="Open the image: Plan" width="320"></p>`
  )

  makeSharedBodyStatic(root, slug)

  const image = root.querySelector('img') as HTMLImageElement
  expect(image.getAttribute('src')).toBe(`/api/shared/${slug}/attachments/${id}`)
  expect(image.getAttribute('alt')).toBe('Plan')
  expect(image.getAttribute('width')).toBe('320')
  expect(['role', 'tabindex', 'aria-label', 'data-action'].some((name) => image.hasAttribute(name))).toBe(
    false
  )
})

test('leaves the code blocks of a shared note to the theme of the page, light on paper only', () => {
  const root = fragment(codeBlock)

  makeSharedBodyStatic(root, slug)

  const block = root.querySelector('figure')
  expect(block?.dataset.theme).toBeUndefined()
  expect(block?.classList.contains('print-light')).toBe(true)
})

test('leaves other images as they are', () => {
  const root = fragment('<p><img src="https://example.test/a.png" alt="A"></p>')

  makeSharedBodyStatic(root, slug)

  expect(root.querySelector('img')?.getAttribute('src')).toBe('https://example.test/a.png')
})

test('does not reload an image that already shows the public file', () => {
  const root = fragment(`<img data-attachment-id="${id}">`)
  makeSharedBodyStatic(root, slug)
  const image = root.querySelector('img') as HTMLImageElement
  const setAttribute = vi.spyOn(image, 'setAttribute')

  makeSharedBodyStatic(root, slug)

  expect(setAttribute).not.toHaveBeenCalled()
})

test('disables the task checkboxes, checked or not', () => {
  const root = fragment(
    '<ul><li><input type="checkbox" class="task-list-item-checkbox"> a</li><li><input type="checkbox" checked> b</li></ul>'
  )

  makeSharedBodyStatic(root, slug)

  const boxes = [...root.querySelectorAll<HTMLInputElement>('input')]
  expect(boxes.every((box) => box.disabled)).toBe(true)
  expect(boxes.map((box) => box.checked)).toEqual([false, true])
})

test('turns links to other notes into plain text and keeps the other links', () => {
  const root = fragment(
    `<p><a class="note-link" href="${noteLinkPrefix}abc#L3" data-note-id="abc">Other</a> <a href="https://example.test/">Site</a> <a href="#intro">Intro</a></p>`
  )

  makeSharedBodyStatic(root, slug)

  const [note, site, anchor] = [...root.querySelectorAll('a')]
  expect(note?.hasAttribute('href')).toBe(false)
  expect(note?.hasAttribute('data-note-id')).toBe(false)
  expect(note?.textContent).toBe('Other')
  expect(site?.getAttribute('href')).toBe('https://example.test/')
  expect(anchor?.getAttribute('href')).toBe('#intro')
})

test('an empty body is left empty', () => {
  const root = fragment('')

  makeSharedBodyStatic(root, slug)

  expect(root.innerHTML).toBe('')
})

test('finds the element a heading slug points to, by its prefixed id', () => {
  const root = fragment('<h2 id="user-content-my-plan">My plan</h2><h2 id="other">Other</h2>')

  expect(anchorElement(root, 'my-plan')?.textContent).toBe('My plan')
  expect(anchorElement(root, 'other')).toBeNull()
  expect(anchorElement(null, 'my-plan')).toBeNull()
})
