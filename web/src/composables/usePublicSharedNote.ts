import { ref, shallowRef, watch, type Ref } from 'vue'
import type { PublicSharedNote } from '@calepin/shared'
import { sharesApi } from '@/api/shares'
import { publicNoteProblemOf, type PublicNoteProblem } from '@/helpers/shared_notes'

export type PublicNoteState = 'loading' | 'ready' | PublicNoteProblem

/**
 * The note behind a public link (SPEC §8.8), fetched without any account:
 * no session store, no local database, no sync. A slug that cannot be one
 * (`null`) is the not-found page without asking the server; a network
 * failure can be tried again with `load`.
 */
export function usePublicSharedNote(slug: Ref<string | null>) {
  const state = ref<PublicNoteState>('loading')
  const note = shallowRef<PublicSharedNote | null>(null)
  let request = 0

  async function load(): Promise<void> {
    const current = (request += 1)
    const asked = slug.value
    note.value = null
    if (asked === null) {
      state.value = 'notFound'
      return
    }
    state.value = 'loading'
    try {
      const loaded = await sharesApi.publicNote(asked)
      if (current !== request) return
      note.value = loaded
      state.value = 'ready'
    } catch (error) {
      if (current === request) state.value = publicNoteProblemOf(error)
    }
  }

  watch(slug, () => void load(), { immediate: true })

  return { state, note, load }
}
