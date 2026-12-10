import { nextTick, onBeforeUnmount, onMounted, shallowRef, watch, type Ref } from 'vue'
import { useAttachmentsStore } from '@/stores/attachments'

/** An image of the preview, as the viewer shows it. */
export interface ViewerImage {
  id: string
  alt: string
  src: string
}

const imageSelector = 'img[data-attachment-id]'

/**
 * Attachment images of the preview (SPEC §8.3): after each render, gives
 * every `<img data-attachment-id>` the object URL of its locally stored file
 * (downloaded on first display when online); an image that is neither stored
 * nor reachable shows a placeholder until the network is back. Also tells the
 * viewer which images the preview holds.
 */
export function usePreviewImages(root: Ref<HTMLElement | null>, html: Ref<string>, unavailable: Ref<string>) {
  const attachments = useAttachmentsStore()
  /** Attachments this preview retained in the store (released when it unmounts, or when they leave the DOM). */
  const held = new Set<string>()
  /** Images of the open viewer and the one shown, null while it is closed. */
  const viewer = shallowRef<{ images: ViewerImage[]; index: number } | null>(null)

  function nodes(): HTMLImageElement[] {
    return [...(root.value?.querySelectorAll<HTMLImageElement>(imageSelector) ?? [])]
  }

  function hold(id: string): void {
    if (!id || held.has(id)) return
    held.add(id)
    attachments.retain(id)
  }

  /** Lets go of the attachments the last render no longer shows. */
  function releaseGone(ids: ReadonlySet<string>): void {
    for (const id of [...held]) {
      if (ids.has(id)) continue
      held.delete(id)
      attachments.release(id)
    }
  }

  function show(node: HTMLImageElement, url: string): void {
    node.src = url
    delete node.dataset.state
    node.removeAttribute('title')
  }

  async function hydrate(): Promise<void> {
    await nextTick()
    const pending: HTMLImageElement[] = []
    const present = nodes()
    releaseGone(new Set(present.map((node) => node.dataset.attachmentId ?? '')))
    for (const node of present) {
      hold(node.dataset.attachmentId ?? '')
      const url = attachments.cachedObjectUrl(node.dataset.attachmentId ?? '')
      if (url) show(node, url)
      else pending.push(node)
    }
    await Promise.all(
      pending.map(async (node) => {
        const url = await attachments.objectUrl(node.dataset.attachmentId ?? '')
        // A newer render replaced this element meanwhile.
        if (!node.isConnected) return
        if (url) return show(node, url)
        node.dataset.state = 'missing'
        node.title = unavailable.value
      })
    )
  }

  /** Opens the viewer on an image of the preview that has its file. */
  function open(node: HTMLImageElement): void {
    const shown = nodes().filter((candidate) => candidate.getAttribute('src'))
    const index = shown.indexOf(node)
    if (index < 0) return
    viewer.value = {
      index,
      images: shown.map((candidate) => ({
        id: candidate.dataset.attachmentId ?? '',
        alt: candidate.getAttribute('alt') ?? '',
        src: candidate.src,
      })),
    }
  }

  function close(): void {
    viewer.value = null
  }

  /** Shows another image of the open viewer. */
  function move(index: number): void {
    if (viewer.value) viewer.value = { ...viewer.value, index }
  }

  /** The image element a click or key event comes from, when it is an attachment image. */
  function imageOf(event: Event): HTMLImageElement | null {
    const target = event.target
    return target instanceof HTMLImageElement && target.matches(imageSelector) ? target : null
  }

  function onDoubleClick(event: MouseEvent): void {
    const node = imageOf(event)
    if (node) open(node)
  }

  /** Enter or Space on a focused image opens it (the double-click's keyboard equivalent). */
  function onKeydown(event: KeyboardEvent): boolean {
    const node = imageOf(event)
    if (!node || (event.key !== 'Enter' && event.key !== ' ')) return false
    event.preventDefault()
    open(node)
    return true
  }

  const retryMissing = () => void hydrate()
  watch(html, hydrate, { flush: 'post' })
  onMounted(() => {
    void hydrate()
    window.addEventListener('online', retryMissing)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('online', retryMissing)
    held.forEach((id) => attachments.release(id))
    held.clear()
  })

  return { viewer, open, close, move, onDoubleClick, onKeydown }
}
