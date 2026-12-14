import { defineStore } from 'pinia'
import type { DeleteAccountInput } from '@calepin/shared'
import { accountDeletionApi } from '@/api/account_deletion'
import { deleteLocalDatabase } from '@/db/session'
import { useAgentsStore } from '@/stores/agents'
import { useAssistantStore } from '@/stores/assistant'
import { useAttachmentsStore } from '@/stores/attachments'
import { useAuthStore } from '@/stores/auth'
import { useEditorStore } from '@/stores/editor'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useSyncStore } from '@/stores/sync'

/**
 * Deletion of the signed-in account (SPEC §9), from the settings. Once the
 * server has accepted it, nothing of the account stays on this device:
 * syncing stops, the local database and the AI provider keys are wiped
 * and the session is forgotten. The server already closed every session.
 */
export const useAccountDeletionStore = defineStore('accountDeletion', () => {
  const auth = useAuthStore()
  const library = useLibraryStore()
  const sync = useSyncStore()
  const agents = useAgentsStore()
  const attachments = useAttachmentsStore()
  const assistant = useAssistantStore()
  const navigation = useNavigationStore()
  const editor = useEditorStore()

  /**
   * Deletes the account with the password (and the two-factor code when it
   * is on), then wipes the device. Answers the purge date (ISO 8601).
   * A refusal (wrong password or code, offline) throws and changes nothing.
   */
  async function deleteAccount(input: DeleteAccountInput): Promise<string> {
    const userId = auth.user?.id
    const { purgeAt } = await accountDeletionApi.delete(input)
    await wipeDevice(userId)
    return purgeAt
  }

  /** Stops what runs on the account's data and removes that data from the device. */
  async function wipeDevice(userId: string | undefined): Promise<void> {
    agents.stop()
    await attachments.stop().catch(() => undefined)
    await sync.stop().catch(() => undefined)
    await library.stop().catch(() => undefined)
    navigation.reset()
    editor.reset()
    assistant.forgetKeys()
    auth.forgetSession()
    if (userId) await deleteLocalDatabase(userId)
  }

  return { deleteAccount }
})
