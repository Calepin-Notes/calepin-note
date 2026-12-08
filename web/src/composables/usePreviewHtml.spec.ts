// @vitest-environment jsdom
import { expect, test, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import type { PreviewLabels } from '@/markdown/env'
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
  alerts: { note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution' },
})

test('renders at once, then again after a typing pause', async () => {
  vi.useFakeTimers()
  const source = ref('# One')
  const scope = effectScope()
  const preview = scope.run(() => usePreviewHtml(source, labels, 100))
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
