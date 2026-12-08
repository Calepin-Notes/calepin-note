import { onScopeDispose, ref, watch, type Ref } from 'vue'
import { cachedHighlight, highlightBlocks } from '@/markdown/highlighter'
import { renderMarkdown } from '@/markdown/renderer'
import type { PreviewLabels } from '@/markdown/env'

/**
 * HTML of the preview, rendered from the note's Markdown after a short
 * pause in typing; code blocks are highlighted as soon as Shiki has their
 * language, which triggers one more render.
 */
export interface PreviewHtmlOptions {
  /** Pause in typing before a render, in ms. */
  delay?: number
  /** While true (a diagram is full screen), renders wait. */
  paused?: Ref<boolean>
}

export function usePreviewHtml(source: Ref<string>, labels: Ref<PreviewLabels>, options: PreviewHtmlOptions = {}) {
  const { delay = 120, paused = ref(false) } = options
  const html = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  let generation = 0
  let held = false

  /**
   * Renders now, then once more when new highlighting is ready: only once,
   * so a note whose blocks do not all fit in the cache cannot loop.
   */
  function render(afterHighlight = false): void {
    generation += 1
    const current = generation
    const result = renderMarkdown(source.value, { labels: labels.value, highlight: cachedHighlight })
    html.value = result.html
    if (afterHighlight) return
    void highlightBlocks(result.codeBlocks)
      .then((changed) => {
        if (changed && current === generation) render(true)
      })
      .catch(() => undefined)
  }

  function schedule(): void {
    clearTimeout(timer)
    if (paused.value) {
      held = true
      return
    }
    timer = setTimeout(() => render(), delay)
  }

  watch(source, schedule)
  watch(paused, (isPaused) => {
    if (isPaused || !held) return
    held = false
    render()
  })
  watch(labels, () => render())
  render()
  onScopeDispose(() => clearTimeout(timer))

  return { html, render }
}
