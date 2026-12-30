import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAgentsStore } from '@/stores/agents'
import { useAssistantStore } from '@/stores/assistant'
import { useAssistantPromptsStore } from '@/stores/assistant_prompts'
import { useAttachmentsStore } from '@/stores/attachments'
import { useAuthStore } from '@/stores/auth'
import { useEditorStore } from '@/stores/editor'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useSyncStore } from '@/stores/sync'

/**
 * The signed-in user's local database and its sync, for a page that shows
 * notes: the main layout (HomePage) and the note window of the desktop app.
 * Each window (or browser tab) opens its own; the sync engines of the
 * windows take turns through a Web Lock (docs/sync-protocol.md).
 */
export function useLocalSession() {
  const { t } = useI18n()
  const auth = useAuthStore()
  const library = useLibraryStore()
  const notebooks = useNotebooksStore()
  const navigation = useNavigationStore()
  const editor = useEditorStore()
  const sync = useSyncStore()
  const agents = useAgentsStore()
  const attachments = useAttachmentsStore()
  const assistant = useAssistantStore()
  const assistantPrompts = useAssistantPromptsStore()

  const loadFailed = ref(false)
  const retrying = ref(false)
  /** Bumped by `open` and `close`: an opening overtaken by a close goes no further. */
  let run = 0

  /**
   * Opens the local database of the signed-in user and starts syncing it. A
   * fresh one gets its default notebook once the first pull is done (or once
   * a cycle cannot reach the server), so a second device does not create a
   * duplicate. A failure shows an error with a retry button instead of
   * loading forever.
   */
  async function open(): Promise<void> {
    const userId = auth.user?.id
    if (!userId) return
    const current = ++run
    const overtaken = () => run !== current
    loadFailed.value = false
    try {
      await library.start(userId)
      if (overtaken()) return
      await assistantPrompts.importFromDevice()
      if (overtaken()) return
      void assistant.offerToAccount()
      await sync.start(userId)
      if (overtaken()) return
      agents.start(userId)
      await attachments.start(userId)
      await sync.waitForInitialSync()
      if (library.ready && !overtaken()) await notebooks.ensureDefault(t('notes.notebook.defaultName'))
    } catch {
      if (!overtaken()) loadFailed.value = true
    }
  }

  // Upgraded by a newer version: nothing here may read or write it any more.
  watch(
    () => library.outdated,
    async (outdated) => {
      if (!outdated) return
      agents.stop()
      await attachments.stop().catch(() => undefined)
      await sync.stop().catch(() => undefined)
    }
  )

  /** Stops syncing and closes what is left of the failed database, then opens it again. */
  async function retry(): Promise<void> {
    retrying.value = true
    try {
      agents.stop()
      await attachments.stop().catch(() => undefined)
      await sync.stop().catch(() => undefined)
      await library.stop().catch(() => undefined)
      await open()
    } finally {
      retrying.value = false
    }
  }

  /** Stops syncing and closes the local database (the outbox stays). */
  async function close(): Promise<void> {
    run += 1
    agents.stop()
    await attachments.stop()
    await sync.stop()
    await library.stop()
    navigation.reset()
    editor.reset()
  }

  return { loadFailed, retrying, open, retry, close }
}
