import { computed, nextTick, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { findMatches, stepMatch } from '@/helpers/text_search'

/**
 * Find in the preview, code blocks included (SPEC §8.3). Matches are shown
 * with the CSS Custom Highlight API, which leaves the rendered HTML alone;
 * browsers without it still count and scroll to matches.
 */
const allName = 'preview-search'
const currentName = 'preview-search-current'

function textNodes(root: HTMLElement): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text)
  return nodes
}

function rangesFor(root: HTMLElement, query: string): Range[] {
  return textNodes(root).flatMap((node) =>
    findMatches(node.data, query).map(({ start, end }) => {
      const range = document.createRange()
      range.setStart(node, start)
      range.setEnd(node, end)
      return range
    })
  )
}

const highlights = () => (typeof CSS !== 'undefined' && 'highlights' in CSS ? CSS.highlights : null)

export function usePreviewSearch(root: Ref<HTMLElement | null>, html: Ref<string>) {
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

  async function refresh(): Promise<void> {
    await nextTick()
    ranges.value = open.value && root.value && query.value ? rangesFor(root.value, query.value) : []
    current.value = ranges.value.length > 0 ? Math.min(Math.max(current.value, 0), ranges.value.length - 1) : -1
    reveal()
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
    void refresh()
  })
  watch([html, open], () => void refresh(), { flush: 'post' })
  onScopeDispose(() => {
    highlights()?.delete(allName)
    highlights()?.delete(currentName)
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
