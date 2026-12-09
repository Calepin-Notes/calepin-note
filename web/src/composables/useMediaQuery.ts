import { onScopeDispose, ref, type Ref } from 'vue'

/**
 * Whether a CSS media query matches, kept up to date while the calling
 * scope lives. `false` in a browser without `matchMedia`.
 */
export function useMediaQuery(query: string): Ref<boolean> {
  const media = typeof window.matchMedia === 'function' ? window.matchMedia(query) : null
  const matches = ref(media?.matches ?? false)
  const onChange = (event: MediaQueryListEvent) => {
    matches.value = event.matches
  }
  media?.addEventListener('change', onChange)
  onScopeDispose(() => media?.removeEventListener('change', onChange))
  return matches
}

/** Whether a media query matches right now, without following it (one-off decisions). */
export function matchesNow(query: string): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(query).matches
}
