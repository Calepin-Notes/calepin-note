import { nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { placePanel, type PanelPosition } from '@/helpers/popover_position'

/**
 * Keeps the panel of a field (a list of choices) against it while open. The
 * panel is a native popover (`popover="manual"`), drawn above everything: a
 * dialog or a scrolling column cannot cut it. It stays where it is in the
 * document, so the keyboard and the focus go through it as usual, within a
 * modal dialog too.
 */
export function useAnchoredPanel(
  anchor: Ref<HTMLElement | null>,
  panel: Ref<HTMLElement | null>,
  open: Ref<boolean>
) {
  const position = ref<PanelPosition>({ top: 0, left: 0, width: 0 })

  /** Places the panel from where the field is now. */
  function place(): void {
    if (!anchor.value || !panel.value) return
    const { top, left, width, height } = anchor.value.getBoundingClientRect()
    const size = { width: panel.value.offsetWidth, height: panel.value.offsetHeight }
    position.value = placePanel({ top, left, width, height }, size, {
      width: window.innerWidth,
      height: window.innerHeight,
    })
  }

  function follow(on: boolean): void {
    const change = on ? window.addEventListener : window.removeEventListener
    change('scroll', place, true)
    change('resize', place)
  }

  /** The panel is in the document: shows it, then places it. */
  async function show(): Promise<void> {
    await nextTick()
    panel.value?.showPopover?.()
    place()
  }

  watch(open, follow)
  onBeforeUnmount(() => follow(false))

  return { position, show, place }
}
