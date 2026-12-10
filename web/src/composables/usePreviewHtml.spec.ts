// @vitest-environment jsdom
import { expect, test, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import type { PreviewLabels } from '@/markdown/env'
import { flushPromises } from '@vue/test-utils'
import { highlightBlocks } from '@/markdown/highlighter'
import { usePreviewHtml } from './usePreviewHtml'

vi.mock('@/markdown/highlighter', () => ({
  cachedHighlight: vi.fn(() => null),
  highlightBlocks: vi.fn(async () => false),
}))

const labels = ref<PreviewLabels>({
  copy: 'Copy',
  zoomIn: '+',
  zoomOut: '-',
  resetZoom: '0',
  fullscreen: 'F',
  openImage: 'O',
  alerts: { note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution' },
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
