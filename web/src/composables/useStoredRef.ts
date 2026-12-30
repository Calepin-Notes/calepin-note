import { onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

/**
 * A ref persisted in localStorage as JSON. `parse` validates what was stored
 * (it may come from an older version or be edited by hand). When `key`
 * changes (another user signs in), the value is read again under the new key.
 * `acrossTabs` takes what another tab writes, for a value every tab must agree
 * on; without it, each tab keeps its own until it loads again.
 */
export function useStoredRef<T>(
  key: MaybeRefOrGetter<string>,
  parse: (raw: string | null) => T,
  { acrossTabs = false } = {}
): Ref<T> {
  /** What another tab wrote, as read here: never written back, it could undo a newer value. */
  let taken: string | null = null
  const state = ref(parse(localStorage.getItem(toValue(key)))) as Ref<T>
  watch(
    () => toValue(key),
    (next) => {
      state.value = parse(localStorage.getItem(next))
    }
  )
  watch(
    state,
    (value) => {
      const stored = JSON.stringify(value)
      const fromAnotherTab = stored === taken
      taken = null
      if (fromAnotherTab) return
      // Already there when another tab wrote it: writing it back could undo a newer value.
      if (localStorage.getItem(toValue(key)) !== stored) localStorage.setItem(toValue(key), stored)
    },
    { deep: true }
  )
  if (acrossTabs) {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== toValue(key)) return
      const value = parse(localStorage.getItem(event.key))
      taken = JSON.stringify(value)
      if (taken !== JSON.stringify(state.value)) state.value = value
      else taken = null
    }
    window.addEventListener('storage', onStorage)
    onScopeDispose(() => window.removeEventListener('storage', onStorage))
  }
  return state
}
