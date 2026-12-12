// @vitest-environment jsdom
// jsdom: happy-dom drops the first element DOMPurify returns, which breaks the preview.
import { afterEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { loadGithubSnippets, cachedGithubSnippet } from '@/markdown/github_snippets'
import { noteLinkHref } from '@/helpers/note_links'
import { testI18n } from '@/test/i18n'
import SharedNoteBody from './SharedNoteBody.vue'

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

const slug = 'AAAAAAAAAAAAAAAAAAAAAA'
const attachmentId = '0190c0de-0000-7000-8000-00000000000a'

/** No Pinia on purpose: the public page has no store. */
async function mountBody(source: string) {
  const wrapper = mount(SharedNoteBody, {
    props: { source, slug },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

test('renders the Markdown of the note', async () => {
  const wrapper = await mountBody('## Plan\n\nSome **bold** text and a [site](https://example.test/).')

  expect(wrapper.get('h2').text()).toBe('Plan')
  expect(wrapper.get('strong').text()).toBe('bold')
  expect(wrapper.get('a').attributes('href')).toBe('https://example.test/')
})

test('removes scripts, event handlers and script URLs written in the note', async () => {
  const wrapper = await mountBody(
    [
      'Before <script>window.hacked = true</script>',
      '<img src="x" onerror="window.hacked = true">',
      '<a href="javascript:window.hacked = true">trap</a>',
      '<iframe src="https://example.test/"></iframe>',
      '<form action="https://example.test/"><input name="q"></form>',
      '<div style="position:fixed;inset:0">cover</div>',
    ].join('\n\n')
  )

  const html = wrapper.html()
  expect(wrapper.findAll('script, iframe, form, style')).toHaveLength(0)
  expect(html).not.toContain('onerror')
  expect(html).not.toContain('javascript:')
  expect(html).not.toContain('position:fixed')
  expect((window as unknown as Record<string, unknown>).hacked).toBeUndefined()
})

test('raw HTML cannot forge an attachment image nor an action of the page', async () => {
  const wrapper = await mountBody(
    `<img data-attachment-id="../../auth/me" alt="forged">\n\n<button data-action="copy-code">x</button>`
  )

  expect(wrapper.find('img').attributes('src')).toBeUndefined()
  expect(wrapper.find('[data-action]').exists()).toBe(false)
})

test('loads attachment images from the public route of the link, as plain images', async () => {
  const wrapper = await mountBody(`![Plan](attachment:${attachmentId})`)

  const image = wrapper.get('img')
  expect(image.attributes('src')).toBe(`/api/shared/${slug}/attachments/${attachmentId}`)
  expect(image.attributes('alt')).toBe('Plan')
  expect(image.attributes('role')).toBeUndefined()
  expect(image.attributes('tabindex')).toBeUndefined()
})

test('shows task checkboxes that cannot be checked', async () => {
  const wrapper = await mountBody('- [ ] milk\n- [x] eggs')
  const boxes = wrapper.findAll<HTMLInputElement>('input[type="checkbox"]')

  const click = new MouseEvent('click', { bubbles: true, cancelable: true })
  boxes[0]?.element.removeAttribute('disabled')
  boxes[0]?.element.dispatchEvent(click)

  expect(boxes.map((box) => box.element.checked)).toEqual([false, true])
  expect(click.defaultPrevented).toBe(true)
  expect(wrapper.findAll('input[disabled]').length + 1).toBe(2)
})

test('links to other notes of the account are plain text', async () => {
  const wrapper = await mountBody(
    `See [the other](${noteLinkHref({ noteId: 'abc', target: { kind: 'note' } })}).`
  )

  const link = wrapper.get('a')
  expect(link.text()).toBe('the other')
  expect(link.attributes('href')).toBeUndefined()
})

test('never looks at GitHub snippets: they need the account', async () => {
  const wrapper = await mountBody(
    'https://github.com/acme/app/blob/0123456789abcdef0123456789abcdef01234567/src/a.ts#L1-L3'
  )

  expect(loadGithubSnippets).not.toHaveBeenCalled()
  expect(cachedGithubSnippet).not.toHaveBeenCalled()
  expect(wrapper.get('a').attributes('href')).toContain('github.com/acme/app')
})

test('scrolls to a heading from an in-page link', async () => {
  const wrapper = await mountBody('[go](#target)\n\n## Target')
  const heading = wrapper.get('h2').element
  heading.scrollIntoView = vi.fn()

  await wrapper.get('a').trigger('click')

  expect(heading.scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
})

test('copies a code block with its button', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  const wrapper = await mountBody('```js\nlet a = 1\n```')

  await wrapper.get('[data-action="copy-code"]').trigger('click')
  await flushPromises()

  expect(writeText).toHaveBeenCalledWith(expect.stringContaining('let a = 1'))
})

test('renders again when the note changes', async () => {
  vi.useFakeTimers()
  const wrapper = mount(SharedNoteBody, {
    props: { source: 'First', slug },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })

  await wrapper.setProps({ source: `Second ![](attachment:${attachmentId})` })
  await vi.advanceTimersByTimeAsync(200)
  vi.useRealTimers()
  await flushPromises()

  expect(wrapper.text()).toContain('Second')
  expect(wrapper.get('img').attributes('src')).toContain(`/api/shared/${slug}/attachments/`)
})
