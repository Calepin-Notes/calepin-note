import { onActivated, onMounted, type Ref } from 'vue'
import { useRoute } from 'vue-router'

/**
 * Brings a settings section into view when the address names its anchor
 * (`/settings/notes#templates`): on mount, and again when its tab comes back
 * from the settings page's `KeepAlive` cache.
 */
export function useAnchorScroll(anchor: string, root: Ref<HTMLElement | null>): void {
  const route = useRoute()

  function scrollWhenNamed(): void {
    if (route?.hash === `#${anchor}`) root.value?.scrollIntoView?.({ block: 'start' })
  }

  onMounted(scrollWhenNamed)
  onActivated(scrollWhenNamed)
}
