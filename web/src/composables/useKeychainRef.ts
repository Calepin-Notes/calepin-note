import { computed, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { NO_KEYCHAIN, type Keychain } from '@/helpers/desktop_keychain'

export interface KeychainRef<T> {
  state: Ref<T>
  /** Whether the value is kept in the keychain (else in localStorage, or in memory until the keychain answers). */
  inKeychain: Readonly<Ref<boolean>>
  /** Forgets the value, in memory, in the keychain and in localStorage. */
  forget(): void
}

/**
 * A ref persisted in the system keychain (desktop app, issue #111), one
 * item per account, read again when another account opens.
 *
 * Kept in localStorage under `storageKey`, as `useStoredRef` does, when no
 * account is open or when the system has no keychain the app can use
 * (`NO_KEYCHAIN`): the web app's behaviour. A value an earlier version left
 * in localStorage moves to the keychain and leaves localStorage, once the
 * keychain holds it (a note window may read the keychain but not write it:
 * it leaves the move to the main window).
 *
 * The keychain is read asynchronously: until it answers, the ref holds
 * `parse(null)` and a change is kept in memory only (never in plain
 * storage), then replaced by what the keychain holds. A value that cannot be saved stays in memory until the
 * app quits.
 */
export function useKeychainRef<T>(
  userId: MaybeRefOrGetter<string | null>,
  storageKey: MaybeRefOrGetter<string>,
  parse: (raw: string | null) => T,
  keychain: Keychain
): KeychainRef<T> {
  const state = ref(parse(null)) as Ref<T>
  /** Where the value is kept; `pending` while the keychain has not answered: nothing is written. */
  const where = ref<'pending' | 'keychain' | 'storage'>('pending')
  /** The value as last read or written: the watcher saves only a change. */
  let persisted = JSON.stringify(state.value)
  /** Bumped on each account change: a late answer for the previous one is dropped. */
  let generation = 0

  function show(value: T): void {
    persisted = JSON.stringify(value)
    state.value = value
  }

  async function open(user: string | null): Promise<void> {
    const current = ++generation
    const key = toValue(storageKey)
    const stored = localStorage.getItem(key)
    where.value = user ? 'pending' : 'storage'
    if (!user) return show(parse(stored))
    let saved: string | null
    try {
      saved = await keychain.load(user)
    } catch (error) {
      if (current !== generation) return
      // No keychain: the web app's storage. Another failure (access denied):
      // nothing is written in plain storage, the value lives in memory.
      where.value = error === NO_KEYCHAIN ? 'storage' : 'keychain'
      if (error === NO_KEYCHAIN) return show(parse(stored))
      return show(parse(null))
    }
    if (current !== generation) return
    where.value = 'keychain'
    if (stored !== null && saved === null) {
      saved = JSON.stringify(parse(stored))
      try {
        await keychain.save(user, saved)
        localStorage.removeItem(key)
      } catch {
        // Not moved (a note window, a locked keychain): shown all the same.
      }
      if (current !== generation) return
    } else if (stored !== null) {
      localStorage.removeItem(key)
    }
    show(parse(saved))
  }

  watch(() => toValue(userId), (user) => void open(user), { immediate: true })

  watch(
    state,
    (value) => {
      const json = JSON.stringify(value)
      if (json === persisted || where.value === 'pending') return
      persisted = json
      const user = toValue(userId)
      if (where.value === 'storage' || !user) return localStorage.setItem(toValue(storageKey), json)
      keychain.save(user, json).catch(() => undefined)
    },
    { deep: true }
  )

  function forget(): void {
    generation += 1
    const user = toValue(userId)
    localStorage.removeItem(toValue(storageKey))
    if (where.value !== 'storage' && user) keychain.clear(user).catch(() => undefined)
    show(parse(null))
  }

  return { state, inKeychain: computed(() => where.value === 'keychain'), forget }
}
