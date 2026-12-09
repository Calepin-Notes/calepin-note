import { computed, type ComputedRef, type Ref } from 'vue'
import { usesEditBar } from '@/helpers/keyboard_inset'
import { useKeyboardInset } from './useKeyboardInset'
import { useScreen } from './useScreen'

/**
 * Touch editing (SPEC §8.1): whether the editor shows the edit bar above
 * the on-screen keyboard instead of its floating toolbars, and how high the
 * keyboard is, for the bar to sit right above it.
 */
export function useEditBar(): { enabled: ComputedRef<boolean>; bottom: Ref<number> } {
  const { isPhone, coarsePointer } = useScreen()
  const bottom = useKeyboardInset()
  const enabled = computed(() =>
    usesEditBar({ phone: isPhone.value, coarsePointer: coarsePointer.value, keyboardInset: bottom.value })
  )
  return { enabled, bottom }
}
