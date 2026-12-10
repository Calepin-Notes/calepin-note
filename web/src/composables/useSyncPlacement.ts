import { computed, type ComputedRef } from 'vue'
import { useRoute } from 'vue-router'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useScreen } from './useScreen'

/**
 * Where the sync indicator sits: at the bottom of the sidebar when the
 * sidebar is shown beside the notes, otherwise in the app header (phone,
 * folded sidebar, pages without a sidebar). Exactly one place at a time, so
 * a single indicator, and a single live region, is mounted.
 */
export function useSyncPlacement(): { inSidebar: ComputedRef<boolean> } {
  const route = useRoute()
  const editor = useEditorStore()
  const layout = useLayoutStore()
  const { isPhone } = useScreen()
  return {
    inSidebar: computed(
      () => route?.name === 'home' && !isPhone.value && !editor.focusMode && !layout.columns.sidebar.collapsed
    ),
  }
}
