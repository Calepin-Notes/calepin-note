import { defineStore } from 'pinia'
import { useLocalDatabase } from '@/db/session'
import {
  attachmentFile,
  attachmentRefusal,
  bytesBase64,
  visibleAttachments,
} from '@/helpers/local_api_attachments'
import { attachmentLimitsOf } from '@/helpers/attachment_limits'
import type { AddAttachmentInput } from '@/helpers/local_api_input'
import { LocalApiError } from '@/helpers/local_api_routes'
import { attachmentFileView, attachmentView } from '@/helpers/local_api_views'
import { useAttachmentsStore } from './attachments'
import { useAuthStore } from './auth'
import { useLibraryStore } from './library'

const notFound = () => new LocalApiError(404, 'not_found')

/**
 * The attachment routes of the desktop app's local HTTP server (SPEC
 * §8.10, issue #198), answered from this device: the metadata pulled or
 * created here, the files cached here (downloaded on first read when
 * online). An added file goes through the attachments store like a pasted
 * image (resized, without metadata, queued for upload), so a script works
 * offline too. Refusals are `LocalApiError`s.
 */
export const useLocalApiAttachmentsStore = defineStore('localApiAttachments', () => {
  const library = useLibraryStore()
  const attachments = useAttachmentsStore()

  /** Refuses a note this device does not hold (trashed notes are still there). */
  async function assertNote(noteId: string): Promise<void> {
    const [note] = await library.readNotes([noteId])
    if (!note || note.deleted_at !== null) throw notFound()
  }

  async function listAttachments(noteId: string) {
    await assertNote(noteId)
    const rows = await useLocalDatabase().attachments.where('note_id').equals(noteId).toArray()
    return { attachments: visibleAttachments(rows).map(attachmentView) }
  }

  async function readAttachment(id: string) {
    const row = await useLocalDatabase().attachments.get(id)
    const [visible] = visibleAttachments(row ? [row] : [])
    if (!visible) throw notFound()
    const file = await attachments.file(id)
    // Known here, but never downloaded and the server is out of reach.
    if (!file) throw new LocalApiError(503, 'attachment_unavailable')
    return attachmentFileView(visible, bytesBase64(new Uint8Array(await file.arrayBuffer())))
  }

  /** Stores the file on the note, or gives back the one holding the same bytes. */
  async function addAttachment(noteId: string, input: AddAttachmentInput) {
    await assertNote(noteId)
    const attached = await attachments.attachImage(noteId, attachmentFile(input), {
      withinQuota: true,
      reuseSame: true,
    })
    if (!('id' in attached)) throw attachmentRefusal(attached.reason, attachmentLimitsOf(useAuthStore().user))
    const row = await useLocalDatabase().attachments.get(attached.id)
    // Just stored, yet gone (the account signed out meanwhile): the app, not the note, is missing.
    if (!row) throw new LocalApiError(503, 'app_unavailable')
    return { created: attached.created, attachment: { ...attachmentView(row), created: attached.created } }
  }

  return { listAttachments, readAttachment, addAttachment }
})
