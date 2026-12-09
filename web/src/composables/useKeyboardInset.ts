import { onScopeDispose, ref, type Ref } from 'vue'
import { keyboardInset } from '@/helpers/keyboard_inset'

/**
 * Height the on-screen keyboard hides at the bottom of the window, live,
 * from `window.visualViewport` (its `resize` and `scroll` events). Without
 * a visual viewport it stays 0: the bottom of the window is then the best
 * place left, and browsers that lack it resize the page for the keyboard.
 */
export function useKeyboardInset(): Ref<number> {
  const viewport = window.visualViewport ?? null
  const inset = ref(0)

  function measure(): void {
    inset.value = keyboardInset(
      viewport
        ? {
            layoutHeight: window.innerHeight,
            height: viewport.height,
            offsetTop: viewport.offsetTop,
            scale: viewport.scale,
          }
        : null
    )
  }

  measure()
  viewport?.addEventListener('resize', measure)
  viewport?.addEventListener('scroll', measure)
  window.addEventListener('resize', measure)
  onScopeDispose(() => {
    viewport?.removeEventListener('resize', measure)
    viewport?.removeEventListener('scroll', measure)
    window.removeEventListener('resize', measure)
  })
  return inset
}
