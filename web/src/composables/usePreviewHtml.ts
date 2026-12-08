import { onScopeDispose, ref, watch, type Ref } from 'vue'
import { cachedHighlight, highlightBlocks } from '@/markdown/highlighter'
import { renderMarkdown } from '@/markdown/renderer'
import type { PreviewLabels } from '@/markdown/env'

/**
 * HTML of the preview, rendered from the note's Markdown after a short
 * pause in typing; code blocks are highlighted as soon as Shiki has their
 * language, which triggers one more render.
 */
export function usePreviewHtml(source: Ref<string>, labels: Ref<PreviewLabels>, delay = 120) {
  const html = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  let generation = 0

  function render(): void {
    generation += 1
    const current = generation
    const result = renderMarkdown(source.value, { labels: labels.value, highlight: cachedHighlight })
    html.value = result.html
    void highlightBlocks(result.codeBlocks)
      .then((changed) => {
        if (changed && current === generation) render()
      })
      .catch(() => undefined)
  }

  function schedule(): void {
    clearTimeout(timer)
    timer = setTimeout(render, delay)
  }

  watch(source, schedule)
  watch(labels, render)
  render()
  onScopeDispose(() => clearTimeout(timer))

  return { html, render }
}
