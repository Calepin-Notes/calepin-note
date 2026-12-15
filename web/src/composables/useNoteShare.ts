import { computed, ref, type Ref } from 'vue'
import { sharedNotePath, sharedNoteUrl } from '@calepin/shared'
import { serverOrigin } from '@/api/server_url'
import { shareProblemOf, type ShareProblem } from '@/helpers/shared_notes'
import { useSharesStore } from '@/stores/shares'
import { useOnline } from './useOnline'

/**
 * Public link of one note, for its share dialog (SPEC §8.8): the active
 * link read from the local database, and the two online-only actions. A
 * failed action changes nothing and is never queued: it reports why, and
 * can be tried again.
 */
export function useNoteShare(noteId: Ref<string>) {
  const shares = useSharesStore()
  const online = useOnline()
  const busy = ref(false)
  const problem = ref<ShareProblem | null>(null)

  const share = computed(() => shares.activeOf(noteId.value))
  /** The full link, on the server's origin (the desktop app is served from elsewhere). */
  const url = computed(() =>
    share.value ? sharedNoteUrl(serverOrigin(), share.value.public_slug) : null
  )
  /** In-app path of the public page. */
  const path = computed(() => (share.value ? sharedNotePath(share.value.public_slug) : null))

  /** Runs one action at a time; resolves to whether it succeeded. */
  async function run(work: () => Promise<unknown>): Promise<boolean> {
    if (busy.value) return false
    busy.value = true
    problem.value = null
    try {
      await work()
      return true
    } catch (error) {
      problem.value = shareProblemOf(error)
      return false
    } finally {
      busy.value = false
    }
  }

  const create = () => run(() => shares.create(noteId.value))
  const revoke = () => run(() => shares.revoke(noteId.value))

  /** Forgets the last failure (the dialog closed). */
  function reset(): void {
    problem.value = null
  }

  return { share, url, path, online, busy, problem, create, revoke, reset }
}
