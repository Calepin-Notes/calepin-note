import { computed, watch, type ComputedRef, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { paneFromQuery, parentPane, queryForPane, shownPane, type StackPane } from '@/helpers/phone_stack'
import { useNavigationStore } from '@/stores/navigation'

/**
 * Stack navigation of the phone layout (SPEC §8.1): sidebar, then note
 * list, then editor. Each step is a history entry (`?pane=` in the URL), so
 * the browser's back button and the system back gesture go down the stack.
 * Choosing a view (sidebar, palette) goes to the list; opening a note (list,
 * palette, `[[` link, new note) goes to the editor. On larger screens the
 * columns sit side by side and the URL does not change.
 */
export function usePhoneStack(isPhone: Ref<boolean>): {
  pane: ComputedRef<StackPane>
  back: () => Promise<void>
} {
  const route = useRoute()
  const router = useRouter()
  const navigation = useNavigationStore()

  const requested = computed(() => paneFromQuery(route.query))
  const pane = computed(() => shownPane(requested.value, navigation.openNote !== null))

  /** Whether the previous history entry is this step (going back then keeps history tidy). */
  function previousEntryIs(target: StackPane): boolean {
    const back = router.options.history.state.back
    return (
      typeof back === 'string' &&
      back === router.resolve({ query: queryForPane(route.query, target) }).fullPath
    )
  }

  /** Moves up to a step; a step already below the current one is reached by going back. */
  async function go(target: StackPane): Promise<void> {
    if (!isPhone.value || requested.value === target) return
    if (parentPane(requested.value) === target && previousEntryIs(target)) return router.back()
    await router.push({ query: queryForPane(route.query, target) })
  }

  /** Back button of the list and editor headers: one step down the stack. */
  async function back(): Promise<void> {
    const target = parentPane(pane.value)
    if (previousEntryIs(target)) return router.back()
    await router.replace({ query: queryForPane(route.query, target) })
  }

  watch(
    () => navigation.viewRequests,
    () => go('list')
  )
  watch(
    () => navigation.noteRequests,
    () => go('editor')
  )

  return { pane, back }
}
