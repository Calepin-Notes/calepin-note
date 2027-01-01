import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { defaultLocale, isLocale } from '@calepin/shared'
import { attachmentLimitsOf } from '@/helpers/attachment_limits'
import { desktopLocalApi, type LocalApiNative } from '@/helpers/desktop_local_api'
import { answerLocalApiRequest, errorAnswer, type LocalApiOperations } from '@/helpers/local_api_dispatch'
import { LocalApiError, type LocalApiRequest } from '@/helpers/local_api_routes'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useLocalApiStore } from '@/stores/local_api'
import { useLocalApiAttachmentsStore } from '@/stores/local_api_attachments'
import { useLocalApiLibraryStore } from '@/stores/local_api_library'
import { useLocalApiNotesStore } from '@/stores/local_api_notes'

/**
 * Desktop app: runs the local HTTP server for scripts (SPEC §8.10) and
 * answers its requests from the local data. Mounted with the signed-in
 * layout of the main window (HomePage): the server follows its setting
 * once the local library is open, and stops when the layout goes (sign
 * out). A request while the library is not open answers 503. No-op on the
 * web, unless `native` is given (tests).
 */
export function useLocalApi(native: LocalApiNative | null = desktopLocalApi()): void {
  if (!native) return
  const server = native
  const { locale } = useI18n()
  const auth = useAuthStore()
  const library = useLibraryStore()
  const localApi = useLocalApiStore()
  const notes = useLocalApiNotesStore()
  const libraryRoutes = useLocalApiLibraryStore()
  const attachmentRoutes = useLocalApiAttachmentsStore()

  const operations: LocalApiOperations = {
    searchNotes: notes.searchNotes,
    readNote: notes.readNote,
    createNote: (input) => notes.createNote(input, isLocale(locale.value) ? locale.value : defaultLocale),
    updateNote: notes.updateNote,
    appendToNote: notes.appendToNote,
    setStatus: notes.setStatus,
    trashNote: notes.trashNote,
    listNotebooks: libraryRoutes.listNotebooks,
    createNotebook: libraryRoutes.createNotebook,
    renameNotebook: libraryRoutes.renameNotebook,
    listTags: libraryRoutes.listTags,
    createTag: libraryRoutes.createTag,
    listTemplates: libraryRoutes.listTemplates,
    listAttachments: attachmentRoutes.listAttachments,
    readAttachment: attachmentRoutes.readAttachment,
    maxAttachmentBytes: () => attachmentLimitsOf(auth.user).maxFileBytes,
    addAttachment: attachmentRoutes.addAttachment,
  }

  async function answer(request: LocalApiRequest): Promise<void> {
    const ready = library.ready && !library.failed
    const reply = ready
      ? await answerLocalApiRequest(request, operations)
      : errorAnswer(new LocalApiError(503, 'app_unavailable'))
    await server.respond(request.id, reply)
  }

  let stopListening: (() => void) | null = null
  let unmounted = false
  onMounted(async () => {
    const stop = await server.listen((request) => void answer(request))
    if (unmounted) stop()
    else stopListening = stop
  })
  watch(
    () => library.ready,
    (ready) => {
      if (ready) void localApi.attach(server)
    },
    { immediate: true }
  )
  onBeforeUnmount(() => {
    unmounted = true
    stopListening?.()
    void localApi.detach()
  })
}
