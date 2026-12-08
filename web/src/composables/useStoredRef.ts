import { ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

/**
 * A ref persisted in localStorage as JSON. `parse` validates what was stored
 * (it may come from an older version or be edited by hand). When `key`
 * changes (another user signs in), the value is read again under the new key.
 */
export function useStoredRef<T>(key: MaybeRefOrGetter<string>, parse: (raw: string | null) => T): Ref<T> {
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
      localStorage.setItem(toValue(key), JSON.stringify(value))
    },
    { deep: true }
  )
  return state
}
