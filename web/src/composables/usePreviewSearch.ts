import { computed, nextTick, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { releaseHighlights, setHighlight } from '@/helpers/highlight_registry'
import { findMatches, stepMatch, type SearchPattern } from '@/helpers/text_search'

/**
 * Find in the preview, code blocks included (SPEC §8.3). Matches are shown
 * with the CSS Custom Highlight API, which leaves the rendered HTML alone;
 * browsers without it still count and scroll to matches. The terms of the
 * note list's search (SPEC §8.5) are marked too, as the search matched
 * them, and fill the find field when it opens empty. Highlight names are
 * shared with the other previews of the page (`highlight_registry`).
 */
const allName = 'preview-search'
const currentName = 'preview-search-current'
const termsName = 'note-search'

/** KaTeX's MathML copy is for screen readers only: matches there would be invisible. */
const hiddenText = '.katex-mathml'

function textNodes(root: HTMLElement): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement?.closest(hiddenText) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  })
  const nodes: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text)
  return nodes
}

function rangesFor(root: HTMLElement, pattern: SearchPattern): Range[] {
  return textNodes(root).flatMap((node) =>
    findMatches(node.data, pattern.text, pattern.mode).map(({ start, end }) => {
      const range = document.createRange()
      range.setStart(node, start)
      range.setEnd(node, end)
      return range
    })
  )
}

export function usePreviewSearch(
  root: Ref<HTMLElement | null>,
  html: Ref<string>,
  terms: Ref<readonly SearchPattern[]> = ref([])
) {
  const open = ref(false)
  const query = ref('')
  const ranges = shallowRef<Range[]>([])
  const current = ref(-1)
  const owner = Symbol('preview')
  let disposed = false

  /** This preview's share of a highlight; nothing once it is gone (a render may still be pending). */
  function mark(name: string, marked: readonly Range[]): void {
    if (!disposed) setHighlight(name, owner, marked)
  }

  function paint(): void {
    mark(allName, ranges.value)
    const active = ranges.value[current.value]
    mark(currentName, active ? [active] : [])
  }

  function reveal(): void {
    paint()
    ranges.value[current.value]?.startContainer.parentElement?.scrollIntoView({ block: 'center' })
  }

  /** Finds the matches again; scrolls to the current one only when the search itself changed. */
  async function refresh(scroll: boolean): Promise<void> {
    await nextTick()
    ranges.value =
      open.value && root.value && query.value
        ? rangesFor(root.value, { text: query.value, mode: 'text' })
        : []
    current.value =
      ranges.value.length > 0 ? Math.min(Math.max(current.value, 0), ranges.value.length - 1) : -1
    if (scroll) reveal()
    else paint()
  }

  /** Marks the list search's terms (after each render of the note). */
  async function paintTerms(): Promise<void> {
    await nextTick()
    const element = root.value
    const termRanges = element ? terms.value.flatMap((term) => rangesFor(element, term)) : []
    mark(termsName, termRanges)
  }

  function move(delta: 1 | -1): void {
    current.value = stepMatch(current.value, ranges.value.length, delta)
    reveal()
  }

  function close(): void {
    open.value = false
    query.value = ''
  }

  watch(query, () => {
    current.value = 0
    void refresh(true)
  })
  watch(open, (isOpen) => {
    if (isOpen && query.value === '' && terms.value[0]) query.value = terms.value[0].text
  })
  watch(open, () => void refresh(true), { flush: 'post' })
  watch([html, terms], () => void paintTerms(), { flush: 'post', immediate: true })
  // The note was edited: matches move, the reader's scroll position stays.
  watch(html, () => void refresh(false), { flush: 'post' })
  onScopeDispose(() => {
    disposed = true
    releaseHighlights(owner)
  })

  return {
    open,
    query,
    count: computed(() => ranges.value.length),
    current,
    next: () => move(1),
    previous: () => move(-1),
    close,
  }
}
