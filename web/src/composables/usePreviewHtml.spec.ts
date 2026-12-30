// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { effectScope, nextTick, ref, shallowRef } from 'vue'
import { githubSnippetTestLabels } from '@/markdown/test_labels'
import type { PreviewLabels } from '@/markdown/env'
import { flushPromises } from '@vue/test-utils'
import { loadGithubSnippets, retryGithubSnippets } from '@/markdown/github_snippets'
import { hasCutHighlights, highlightBlocks } from '@/markdown/highlighter'
import type { PluginMarkdown } from '@/markdown/renderer'
import { snippetSettleDelay } from './snippet_requests'
import { usePreviewHtml } from './usePreviewHtml'

vi.mock('@/markdown/highlighter', () => ({
  cachedHighlight: vi.fn(() => null),
  hasCutHighlights: vi.fn(() => false),
  highlightBlocks: vi.fn(async () => false),
}))

const snippets = vi.hoisted(() => ({
  states: new Map<string, unknown>(),
  listeners: new Set<() => void>(),
}))

vi.mock('@/markdown/github_snippets', () => ({
  cachedGithubSnippet: vi.fn((link: { path: string }) => snippets.states.get(link.path) ?? null),
  loadGithubSnippets: vi.fn(async () => undefined),
  retryGithubSnippets: vi.fn(),
  onGithubSnippetsChange: vi.fn((listener: () => void) => {
    snippets.listeners.add(listener)
    return () => snippets.listeners.delete(listener)
  }),
}))

const permalink = 'https://github.com/acme/tools/blob/main/a.ts#L1-L2'
const loadedSnippet = {
  status: 'loaded',
  snippet: { code: 'first\nsecond', startLine: 1, endLine: 2, truncated: false },
}

/** The loader found something: it tells every preview. */
function snippetsChanged(): void {
  for (const listener of [...snippets.listeners]) listener()
}

beforeEach(() => {
  snippets.states.clear()
  snippets.listeners.clear()
  vi.mocked(loadGithubSnippets).mockClear()
  vi.mocked(retryGithubSnippets).mockClear()
})

const labels = ref<PreviewLabels>({
  copy: 'Copy',
  zoomIn: '+',
  zoomOut: '-',
  resetZoom: '0',
  fullscreen: 'F',
  diagram: '',
  openImage: 'O',
  alerts: { note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution' },
  githubSnippet: githubSnippetTestLabels,
})

test('renders at once, then again after a typing pause', async () => {
  vi.useFakeTimers()
  const source = ref('# One')
  const scope = effectScope()
  const preview = scope.run(() => usePreviewHtml(source, labels, { delay: 100 }))
  expect(preview?.html.value).toContain('One</h1>')

  source.value = '# Two'
  await Promise.resolve()
  expect(preview?.html.value).toContain('One</h1>')
  vi.advanceTimersByTime(100)
  expect(preview?.html.value).toContain('Two</h1>')

  scope.stop()
  vi.useRealTimers()
})

test('renders an empty note as empty HTML', () => {
  const scope = effectScope()
  const preview = scope.run(() => usePreviewHtml(ref(''), labels))
  expect(preview?.html.value).toBe('')
  scope.stop()
})

test('renders once more after highlighting, never in a loop', async () => {
  vi.mocked(highlightBlocks).mockClear()
  vi.mocked(highlightBlocks).mockResolvedValue(true)
  const scope = effectScope()
  scope.run(() => usePreviewHtml(ref('```ts\nx\n```'), labels))

  await flushPromises()

  expect(highlightBlocks).toHaveBeenCalledTimes(1)
  scope.stop()
  vi.mocked(highlightBlocks).mockResolvedValue(false)
})

test('tries again later the blocks a busy device left without colors, until none is left', async () => {
  vi.useFakeTimers()
  vi.mocked(highlightBlocks).mockClear().mockResolvedValue(true)
  vi.mocked(hasCutHighlights).mockReturnValueOnce(true).mockReturnValue(false)
  const scope = effectScope()
  scope.run(() => usePreviewHtml(ref('```ts\nx\n```'), labels))

  await vi.advanceTimersByTimeAsync(1_000)
  expect(highlightBlocks).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(60_000)

  expect(highlightBlocks).toHaveBeenCalledTimes(2)
  scope.stop()
  vi.mocked(highlightBlocks).mockResolvedValue(false)
  vi.useRealTimers()
})

test('a closed preview does not try again', async () => {
  vi.useFakeTimers()
  vi.mocked(highlightBlocks).mockClear()
  vi.mocked(hasCutHighlights).mockReturnValue(true)
  const scope = effectScope()
  scope.run(() => usePreviewHtml(ref('```ts\nx\n```'), labels))

  scope.stop()
  await vi.advanceTimersByTimeAsync(60_000)

  expect(highlightBlocks).toHaveBeenCalledTimes(1)
  vi.mocked(hasCutHighlights).mockReturnValue(false)
  vi.useRealTimers()
})

test('holds renders while paused, then catches up', async () => {
  vi.useFakeTimers()
  const source = ref('# One')
  const paused = ref(true)
  const scope = effectScope()
  const preview = scope.run(() => usePreviewHtml(source, labels, { delay: 10, paused }))

  source.value = '# Two'
  await nextTick()
  vi.advanceTimersByTime(50)
  expect(preview?.html.value).toContain('One</h1>')

  paused.value = false
  await nextTick()
  expect(preview?.html.value).toContain('Two</h1>')
  scope.stop()
  vi.useRealTimers()
})

test('shows a GitHub link as a placeholder and asks for its code', () => {
  const scope = effectScope()
  const preview = scope.run(() => usePreviewHtml(ref(`text\n\n${permalink}`), labels))

  expect(preview?.html.value).toContain('github-snippet-pending')
  expect(preview?.html.value).toContain(`href="${permalink}"`)
  expect(loadGithubSnippets).toHaveBeenCalledTimes(1)
  expect(vi.mocked(loadGithubSnippets).mock.calls[0]?.[0]).toMatchObject([{ owner: 'acme', path: 'a.ts' }])
  scope.stop()
})

test('asks for nothing when the note has no GitHub snippet link', () => {
  const scope = effectScope()
  scope.run(() => usePreviewHtml(ref(`see ${permalink} here`), labels))

  expect(loadGithubSnippets).not.toHaveBeenCalled()
  scope.stop()
})

test('renders the code once the loader has it, and highlights it', async () => {
  vi.mocked(highlightBlocks).mockClear()
  const scope = effectScope()
  const preview = scope.run(() => usePreviewHtml(ref(permalink), labels))
  await flushPromises()

  snippets.states.set('a.ts', loadedSnippet)
  snippetsChanged()

  expect(preview?.html.value).toContain('<span class="line">first</span>')
  expect(preview?.html.value).not.toContain('github-snippet-pending')
  expect(vi.mocked(highlightBlocks).mock.calls.at(-1)?.[0]).toEqual([{ code: 'first\nsecond', lang: 'ts' }])
  scope.stop()
})

test('renders a failure with its message', () => {
  snippets.states.set('a.ts', { status: 'failed', reason: 'not_found' })
  const scope = effectScope()
  const preview = scope.run(() => usePreviewHtml(ref(permalink), labels))

  expect(preview?.html.value).toContain('github-snippet-failed')
  expect(preview?.html.value).toContain('Not found')
  scope.stop()
})

test('a snippet that arrives while paused waits for the pause to end', async () => {
  const paused = ref(false)
  const scope = effectScope()
  const preview = scope.run(() => usePreviewHtml(ref(permalink), labels, { paused }))
  paused.value = true
  await nextTick()

  snippets.states.set('a.ts', loadedSnippet)
  snippetsChanged()
  expect(preview?.html.value).toContain('github-snippet-pending')

  paused.value = false
  await nextTick()
  expect(preview?.html.value).toContain('<span class="line">first</span>')
  scope.stop()
})

test('tries the failed snippets again when the network comes back', () => {
  snippets.states.set('a.ts', { status: 'failed', reason: 'offline' })
  const scope = effectScope()
  scope.run(() => usePreviewHtml(ref(permalink), labels))
  expect(loadGithubSnippets).toHaveBeenCalledTimes(1)

  window.dispatchEvent(new Event('online'))

  expect(retryGithubSnippets).toHaveBeenCalledTimes(1)
  expect(loadGithubSnippets).toHaveBeenCalledTimes(2)
  scope.stop()
})

test('stops listening to the loader and the network once disposed', () => {
  const scope = effectScope()
  scope.run(() => usePreviewHtml(ref(permalink), labels))
  scope.stop()

  window.dispatchEvent(new Event('online'))
  snippetsChanged()

  expect(snippets.listeners.size).toBe(0)
  expect(retryGithubSnippets).not.toHaveBeenCalled()
  expect(loadGithubSnippets).toHaveBeenCalledTimes(1)
})

test('with the setting off, a GitHub link stays a link and nothing is asked', () => {
  snippets.states.set('a.ts', loadedSnippet)
  const scope = effectScope()
  const preview = scope.run(() =>
    usePreviewHtml(ref(`text\n\n${permalink}`), labels, { githubSnippets: ref(false) })
  )

  expect(preview?.html.value).not.toContain('github-snippet')
  expect(preview?.html.value).toContain(`<a href="${permalink}"`)
  expect(loadGithubSnippets).not.toHaveBeenCalled()
  scope.stop()
})

test('turning the setting on or off renders the open note again', async () => {
  const githubSnippets = ref(false)
  const scope = effectScope()
  const preview = scope.run(() => usePreviewHtml(ref(permalink), labels, { githubSnippets }))
  expect(preview?.html.value).not.toContain('github-snippet')

  githubSnippets.value = true
  await nextTick()

  expect(preview?.html.value).toContain('github-snippet-pending')
  expect(loadGithubSnippets).toHaveBeenCalledTimes(1)

  githubSnippets.value = false
  await nextTick()

  expect(preview?.html.value).not.toContain('github-snippet')
  expect(loadGithubSnippets).toHaveBeenCalledTimes(1)
  scope.stop()
})

test("renders again when a plugin's Markdown rule comes after the first render", async () => {
  const plugins = shallowRef<PluginMarkdown | null>(null)
  const scope = effectScope()
  const preview = scope.run(() => usePreviewHtml(ref('hello'), labels, { plugins }))
  expect(preview?.html.value).not.toContain('<mark>')

  plugins.value = {
    rules: [
      {
        owner: { id: 'p', name: 'P' },
        rule: (md) => {
          md.renderer.rules.text = (tokens, index) => `<mark>${tokens[index]?.content ?? ''}</mark>`
        },
      },
    ],
    report: () => undefined,
  }
  await nextTick()

  expect(preview?.html.value).toContain('<mark>hello</mark>')
  scope.stop()
})

const linkTo = (range: string) => `https://github.com/acme/tools/blob/main/a.ts#${range}`
/** Ranges asked to the network, in order. */
const askedRanges = () =>
  vi
    .mocked(loadGithubSnippets)
    .mock.calls.filter(([, options]) => options?.network !== false)
    .flatMap(([links]) => links.map((link) => [link.startLine, link.endLine]))

/** A preview of a note being edited, on fake timers. */
function editedPreview(first: string) {
  vi.useFakeTimers()
  const source = ref(first)
  const editedNote = ref('n1')
  const scope = effectScope()
  scope.run(() => usePreviewHtml(source, labels, { delay: 100, editedNote }))
  const type = async (text: string, pause = 200) => {
    source.value = text
    await nextTick()
    await vi.advanceTimersByTimeAsync(pause)
  }
  const close = () => {
    scope.stop()
    vi.useRealTimers()
  }
  return { source, editedNote, type, stop: () => scope.stop(), close }
}

test('typing a range asks the network for the last one only', async () => {
  const { type, close } = editedPreview('')

  for (const range of ['L1', 'L10', 'L10-L2', 'L10-L20']) await type(linkTo(range))
  expect(askedRanges()).toEqual([])
  await vi.advanceTimersByTimeAsync(snippetSettleDelay)

  expect(askedRanges()).toEqual([[10, 20]])
  close()
})

test('a typed link is looked for in the local cache at once', async () => {
  const { type, close } = editedPreview('')

  await type(linkTo('L1'))

  expect(vi.mocked(loadGithubSnippets).mock.calls).toMatchObject([[[{ startLine: 1 }], { network: false }]])
  close()
})

test('typing elsewhere does not put off a link, nor make one already asked wait', async () => {
  const { type, close } = editedPreview(linkTo('L1'))
  expect(askedRanges()).toEqual([[1, 1]])
  vi.mocked(loadGithubSnippets).mockClear()
  const both = `${linkTo('L1')}\n\n${linkTo('L5')}`

  await type(both, 500)
  expect(askedRanges()).toEqual([[1, 1]])
  await type(`${both}\n\nmore`, 500)

  expect(askedRanges()).toEqual([
    [1, 1],
    [1, 1],
    [5, 5],
  ])
  close()
})

test('another note opened in the same preview asks at once', async () => {
  const { source, editedNote, close } = editedPreview('text')

  editedNote.value = 'n2'
  source.value = linkTo('L3')
  await nextTick()
  await vi.advanceTimersByTimeAsync(100)

  expect(askedRanges()).toEqual([[3, 3]])
  close()
})

test('a link typed just before the preview closes is not asked', async () => {
  const { type, stop, close } = editedPreview('')
  await type(linkTo('L3'))

  stop()
  await vi.advanceTimersByTimeAsync(2 * snippetSettleDelay)

  expect(askedRanges()).toEqual([])
  close()
})
