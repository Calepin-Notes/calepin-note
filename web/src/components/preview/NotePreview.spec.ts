// @vitest-environment jsdom
// jsdom: happy-dom drops the first element DOMPurify returns, which breaks the preview.
import { afterEach, expect, test, vi } from 'vitest'
import { createPinia } from 'pinia'
import { loadGithubSnippets } from '@/markdown/github_snippets'
import { useEditorStore } from '@/stores/editor'
import { flushPromises, mount } from '@vue/test-utils'
import { noteLinkHref } from '@/helpers/note_links'
import { useAttachmentsStore } from '@/stores/attachments'
import { testI18n } from '@/test/i18n'
import NotePreview from './NotePreview.vue'

vi.mock('@/markdown/highlighter', () => ({
  cachedHighlight: vi.fn(() => null),
  highlightBlocks: vi.fn(async () => false),
}))

vi.mock('@/markdown/github_snippets', () => ({
  cachedGithubSnippet: vi.fn(() => null),
  loadGithubSnippets: vi.fn(async () => undefined),
  retryGithubSnippets: vi.fn(),
  onGithubSnippetsChange: vi.fn(() => () => undefined),
}))

const mountPreview = (source: string, readOnly = false) =>
  mount(NotePreview, {
    props: { source, readOnly },
    global: { plugins: [testI18n(), createPinia()] },
    attachTo: document.body,
  })

afterEach(() => {
  document.body.innerHTML = ''
})

test('says there is nothing to preview for a blank note', () => {
  const wrapper = mountPreview('  ')
  expect(wrapper.text()).toContain('Nothing to preview yet.')
})

test('asks to toggle the task on the clicked line', async () => {
  const wrapper = mountPreview('# Todo\n\n- [ ] milk\n- [ ] eggs')

  await wrapper.findAll('input[type="checkbox"]')[1]?.trigger('click')

  expect(wrapper.emitted('toggleTask')).toEqual([[4]])
})

test('leaves tasks alone in a read-only note', async () => {
  const wrapper = mountPreview('- [ ] milk', true)
  await wrapper.get('input[type="checkbox"]').trigger('click')
  expect(wrapper.emitted('toggleTask')).toBeUndefined()
})

test('opens a note link inside the app', async () => {
  const wrapper = mountPreview(
    `[See](${noteLinkHref({ noteId: 'note-2', target: { kind: 'lines', from: 3, to: 5 } })})`
  )

  await wrapper.get('a.note-link').trigger('click')

  expect(wrapper.emitted('openLink')?.[0]?.[0]).toEqual({
    noteId: 'note-2',
    target: { kind: 'lines', from: 3, to: 5 },
  })
})

test('copies the code of a block', async () => {
  const writeText = vi.fn(async () => undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  const wrapper = mountPreview('```js\nlet a = 1\n```')

  await wrapper.get('[data-action="copy-code"]').trigger('click')
  await flushPromises()

  expect(writeText).toHaveBeenCalledWith('let a = 1')
  expect(wrapper.get('[data-action="copy-code"]').attributes('data-copied')).toBe('true')
})

test('opens the search with Ctrl+F', async () => {
  const wrapper = mountPreview('Hello world')
  await wrapper.get('[data-testid="note-preview"]').trigger('keydown', { key: 'f', ctrlKey: true })
  expect(wrapper.find('[data-testid="preview-search"] input').exists()).toBe(true)
})

test('ignores a checkbox written in raw HTML', async () => {
  const wrapper = mountPreview('- [ ] milk\n\n<div data-source-line="1"><input type="checkbox"> Accept</div>')

  await wrapper.findAll('input[type="checkbox"]')[1]?.trigger('click')

  expect(wrapper.emitted('toggleTask')).toBeUndefined()
})

test('scrolls to a heading from an in-page link', async () => {
  const scrolled = vi.fn()
  Element.prototype.scrollIntoView = scrolled
  const wrapper = mountPreview('[Go](#title)\n\n# Title')

  await wrapper.get('a[href="#title"]').trigger('click')

  expect(scrolled).toHaveBeenCalledTimes(1)
  expect(scrolled.mock.contexts[0]).toBe(wrapper.get('h1').element)
})

const imageId = '0190c0de-0000-7000-8000-000000000001'

function mountWithImage(readOnly = false, url: string | null = 'blob:cat') {
  const pinia = createPinia()
  const store = useAttachmentsStore(pinia)
  vi.spyOn(store, 'objectUrl').mockResolvedValue(url)
  const wrapper = mount(NotePreview, {
    props: { source: `![w:320 my cat](attachment:${imageId})`, readOnly },
    global: { plugins: [testI18n(), pinia] },
    attachTo: document.body,
  })
  return wrapper
}

test('shows an attachment image from its local file, at the asked size', async () => {
  const wrapper = mountWithImage()
  await flushPromises()

  const image = wrapper.get('img[data-attachment-id]')
  expect(image.attributes('src')).toBe('blob:cat')
  expect(image.attributes('width')).toBe('320')
  expect(image.attributes('alt')).toBe('my cat')
})

test('says a missing image may be deleted, not only offline', async () => {
  const wrapper = mountWithImage(false, null)
  await flushPromises()

  const image = wrapper.get('img[data-attachment-id]')
  expect(image.attributes('data-state')).toBe('missing')
  expect(image.attributes('title')).toBe('Image deleted or not available offline')
})

test('opens the viewer when the image is double-clicked, and closes it again', async () => {
  const wrapper = mountWithImage()
  await flushPromises()

  await wrapper.get('img[data-attachment-id]').trigger('dblclick')
  const viewer = wrapper.get('[data-testid="image-viewer-image"]')
  expect(viewer.attributes('src')).toBe('blob:cat')
  expect(wrapper.get('[data-testid="image-viewer"] h2').text()).toBe('my cat')

  await wrapper.get('button[aria-label="Close"]').trigger('click')
  expect(wrapper.find('[data-testid="image-viewer-image"]').exists()).toBe(false)
})

test('opens the viewer from the keyboard on a focused image', async () => {
  const wrapper = mountWithImage()
  await flushPromises()

  await wrapper.get('img[data-attachment-id]').trigger('keydown', { key: 'Enter' })

  expect(wrapper.find('[data-testid="image-viewer-image"]').exists()).toBe(true)
})

test('asks the note to delete the image once confirmed in the viewer', async () => {
  const wrapper = mountWithImage()
  await flushPromises()
  await wrapper.get('img[data-attachment-id]').trigger('dblclick')

  await wrapper.get('[data-testid="image-viewer"] button:not([aria-label])').trigger('click')
  await wrapper
    .findAll('[data-testid="image-viewer"] button')
    .find((button) => button.text() === 'Delete')
    ?.trigger('click')

  expect(wrapper.emitted('deleteImage')).toEqual([[imageId]])
  expect(wrapper.find('[data-testid="image-viewer-image"]').exists()).toBe(false)
})

test('follows the GitHub snippets setting of the device, and renders again when it changes', async () => {
  localStorage.clear()
  vi.mocked(loadGithubSnippets).mockClear()
  const pinia = createPinia()
  const editor = useEditorStore(pinia)
  editor.setPreference('githubSnippets', false)
  const permalink = 'https://github.com/acme/tools/blob/main/a.ts#L1-L2'
  const wrapper = mount(NotePreview, {
    props: { source: permalink },
    global: { plugins: [testI18n(), pinia] },
    attachTo: document.body,
  })

  expect(wrapper.find('.github-snippet').exists()).toBe(false)
  expect(wrapper.get('p > a').attributes('href')).toBe(permalink)
  expect(loadGithubSnippets).not.toHaveBeenCalled()

  editor.setPreference('githubSnippets', true)
  await flushPromises()

  expect(wrapper.find('.github-snippet').exists()).toBe(true)
  expect(loadGithubSnippets).toHaveBeenCalledTimes(1)
  localStorage.clear()
})

const convertButton = '[data-action="convert-list"]'
const mountNote = (source: string, readOnly = false) =>
  mount(NotePreview, {
    props: { source, readOnly, noteId: 'note-1' },
    global: { plugins: [testI18n(), createPinia()] },
    attachTo: document.body,
  })

test('asks to convert the list whose menu was used', async () => {
  const wrapper = mountNote('- a\n  - b\n\ntext\n\n1. c')
  const buttons = wrapper.findAll(convertButton)
  expect(buttons).toHaveLength(2)

  await buttons[1]?.trigger('click')
  await flushPromises()
  expect(wrapper.get('[aria-checked="true"]').text()).toBe('Numbered list')
  await wrapper.findAll('[role="menuitemradio"]')[0]?.trigger('click')

  expect(wrapper.emitted('convertList')).toEqual([[6, 'task']])
  expect(wrapper.find('[role="menu"]').exists()).toBe(false)
})

test('choosing the kind the list already has changes nothing', async () => {
  const wrapper = mountNote('- a')
  await wrapper.get(convertButton).trigger('click')
  await wrapper.get('[aria-checked="true"]').trigger('click')
  expect(wrapper.emitted('convertList')).toBeUndefined()
})

test('offers no conversion in a read-only note or outside of a note', () => {
  expect(mountNote('- a', true).find(convertButton).exists()).toBe(false)
  expect(mountPreview('- a').find(convertButton).exists()).toBe(false)
})

test('a note cannot forge the conversion button', () => {
  const wrapper = mountNote(
    '<div class="convertible-list"><button data-action="convert-list">x</button></div>'
  )
  expect(wrapper.find(convertButton).exists()).toBe(false)
})
