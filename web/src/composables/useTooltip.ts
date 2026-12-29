import { onScopeDispose, ref, watch, type Ref } from 'vue'

/** Pause of the pointer on the control before its tooltip shows (ms). */
export const TOOLTIP_DELAY = 400

/** Hides the tooltip shown now: only one is on screen at a time. */
let hideShown: (() => void) | null = null

/**
 * When the tooltip of a control is shown: after a pause of the pointer on
 * it, at once when it takes the keyboard focus, never for a finger. Leaving
 * the control, using it or pressing Escape hides it.
 */
export function useTooltip(anchor: Ref<HTMLElement | null>, enabled: () => boolean) {
  const shown = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  function hide(): void {
    clearTimeout(timer)
    shown.value = false
    document.removeEventListener('keydown', onKeydown, true)
    if (hideShown === hide) hideShown = null
  }

  function show(): void {
    clearTimeout(timer)
    if (!enabled() || shown.value) return
    hideShown?.()
    hideShown = hide
    shown.value = true
    document.addEventListener('keydown', onKeydown, true)
  }

  /** Escape keeps its other effects: a tooltip is no step to go back from. */
  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') hide()
  }

  function onPointerEnter(event: PointerEvent): void {
    if (event.pointerType === 'touch') return
    clearTimeout(timer)
    timer = setTimeout(show, TOOLTIP_DELAY)
  }

  function onFocus(): void {
    if (anchor.value?.matches(':focus-visible')) show()
  }

  const listeners = [
    ['pointerenter', onPointerEnter],
    ['pointerleave', hide],
    ['pointerdown', hide],
    ['click', hide],
    ['focus', onFocus],
    ['blur', hide],
  ] as const

  watch(
    anchor,
    (element, previous) => {
      for (const [name, listener] of listeners) {
        previous?.removeEventListener(name, listener as EventListener)
        element?.addEventListener(name, listener as EventListener)
      }
    },
    { immediate: true, flush: 'post' }
  )
  watch(enabled, (isEnabled) => {
    if (!isEnabled) hide()
  })
  onScopeDispose(hide)

  return { shown, hide }
}
