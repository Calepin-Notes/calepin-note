import { computed, nextTick, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { matchRanges, textBlocks } from '@/helpers/preview_text'
import { stepMatch } from '@/helpers/text_search'

/**
 * Find in the preview, code blocks included (SPEC §8.3); a phrase cut by
 * formatting is one match (see `preview_text.ts`). Matches are shown
 * with the CSS Custom Highlight API, which leaves the rendered HTML alone;
 * browsers without it still count and scroll to matches. The terms of the
 * note list's search (SPEC §8.5) are marked too, and fill the find field
 * when it opens empty.
 */
const allName = 'preview-search'
const currentName = 'preview-search-current'
const termsName = 'note-search'

const highlights = () => (typeof CSS !== 'undefined' && 'highlights' in CSS ? CSS.highlights : null)

export function usePreviewSearch(
  root: Ref<HTMLElement | null>,
  html: Ref<string>,
  terms: Ref<readonly string[]> = ref([])
) {
  const open = ref(false)
  const query = ref('')
  const ranges = shallowRef<Range[]>([])
  const current = ref(-1)

  function paint(): void {
    const registry = highlights()
    if (!registry) return
    registry.set(allName, new Highlight(...ranges.value))
    const active = ranges.value[current.value]
    registry.set(currentName, active ? new Highlight(active) : new Highlight())
  }

  function reveal(): void {
    paint()
    ranges.value[current.value]?.startContainer.parentElement?.scrollIntoView({ block: 'center' })
  }

  /** Finds the matches again; scrolls to the current one only when the search itself changed. */
  async function refresh(scroll: boolean): Promise<void> {
    await nextTick()
    ranges.value =
      open.value && root.value && query.value ? matchRanges(textBlocks(root.value), query.value) : []
    current.value =
      ranges.value.length > 0 ? Math.min(Math.max(current.value, 0), ranges.value.length - 1) : -1
    if (scroll) reveal()
    else paint()
  }

  /** Marks the list search's terms (after each render of the note). */
  async function paintTerms(): Promise<void> {
    await nextTick()
    const registry = highlights()
    if (!registry) return
    // The note is read once for all the terms, and not at all without a search.
    const blocks = root.value && terms.value.length > 0 ? textBlocks(root.value) : []
    const termRanges = terms.value.flatMap((term) => matchRanges(blocks, term))
    registry.set(termsName, new Highlight(...termRanges))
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
    if (isOpen && query.value === '' && terms.value[0]) query.value = terms.value[0]
  })
  watch(open, () => void refresh(true), { flush: 'post' })
  watch([html, terms], () => void paintTerms(), { flush: 'post', immediate: true })
  // The note was edited: matches move, the reader's scroll position stays.
  watch(html, () => void refresh(false), { flush: 'post' })
  onScopeDispose(() => {
    highlights()?.delete(allName)
    highlights()?.delete(currentName)
    highlights()?.delete(termsName)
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
