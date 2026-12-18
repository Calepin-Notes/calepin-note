import { onActivated, onMounted, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'

export interface AnchorScrollOptions {
  /**
   * Changed to bring the section into view again while the address already
   * names its anchor (a command run from that very page leaves the address
   * as it is).
   */
  again?: Ref<unknown>
}

/**
 * Brings a settings section into view when the address names its anchor
 * (`/settings/notes#templates`): on mount, when the address comes to name
 * it, again when its tab comes back from the settings page's `KeepAlive`
 * cache, and on each change of `again`.
 */
export function useAnchorScroll(
  anchor: string,
  root: Ref<HTMLElement | null>,
  options: AnchorScrollOptions = {}
): void {
  const route = useRoute()

  function scrollWhenNamed(): void {
    if (route?.hash === `#${anchor}`) root.value?.scrollIntoView?.({ block: 'start' })
  }

  onMounted(scrollWhenNamed)
  onActivated(scrollWhenNamed)
  watch([() => route?.hash, () => options.again?.value], scrollWhenNamed, { flush: 'post' })
}
