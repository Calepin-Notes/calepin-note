import { onScopeDispose, ref, type Ref } from 'vue'

/** Width of the window in CSS pixels, live while the calling scope lives. */
export function useWindowWidth(): Ref<number> {
  const width = ref(window.innerWidth)
  const onResize = () => {
    width.value = window.innerWidth
  }
  window.addEventListener('resize', onResize)
  onScopeDispose(() => window.removeEventListener('resize', onResize))
  return width
}
