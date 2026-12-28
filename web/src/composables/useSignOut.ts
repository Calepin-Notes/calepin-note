import { inject, type InjectionKey } from 'vue'

/** Opens the sign-out dialog, held by the signed-in layout (`HomePage.vue`). */
export const signOutKey: InjectionKey<() => void> = Symbol('signOut')

/** For a page inside the signed-in layout: a function that asks to sign out. */
export function useSignOut(): () => void {
  const open = inject(signOutKey)
  if (!open) throw new Error('useSignOut() needs the signed-in layout')
  return open
}
