// @vitest-environment jsdom
// jsdom: happy-dom drops the first element DOMPurify returns, which breaks the preview.
import { afterEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { noteLinkHref } from '@/helpers/note_links'
import { testI18n } from '@/test/i18n'
import NotePreview from './NotePreview.vue'

vi.mock('@/markdown/highlighter', () => ({
  cachedHighlight: vi.fn(() => null),
  highlightBlocks: vi.fn(async () => false),
}))

const mountPreview = (source: string, readOnly = false) =>
  mount(NotePreview, { props: { source, readOnly }, global: { plugins: [testI18n()] }, attachTo: document.body })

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
  const wrapper = mountPreview(`[See](${noteLinkHref({ noteId: 'note-2', target: { kind: 'lines', from: 3, to: 5 } })})`)

  await wrapper.get('a.note-link').trigger('click')

  expect(wrapper.emitted('openLink')?.[0]?.[0]).toEqual({ noteId: 'note-2', target: { kind: 'lines', from: 3, to: 5 } })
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
  expect(wrapper.find('input[type="search"]').exists()).toBe(true)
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
