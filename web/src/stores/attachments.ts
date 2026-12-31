import { ref } from 'vue'
import { defineStore } from 'pinia'
import { isAttachmentMimeType } from '@calepin/shared'
import { liveQuery, type Subscription } from 'dexie'
import { i18n } from '@/i18n'
import { attachmentTransportFor, type AttachmentTransport } from '@/api/attachments'
import { browserImageCodec } from '@/attachments/browser_codec'
import { AttachmentLibrary, AttachmentQuotaError, type AddAttachmentOptions } from '@/attachments/library'
import { AttachmentUploader, type AttachmentUploaderOptions } from '@/attachments/uploader'
import type { LocalDatabase } from '@/db/database'
import { useLocalDatabase } from '@/db/session'
import { collectAttachments, type ArchivedAttachment } from '@/export/attachment_files'
import { attachmentLimitsOf } from '@/helpers/attachment_limits'
import { citesAttachment, describeFailedUploads, type FailedUpload } from '@/helpers/attachment_upload'
import { blobToDataUri } from '@/helpers/data_uri'
import { imageMarkdown } from '@/helpers/image_markdown'
import { ImageRejectedError, type ImageCodec, type ImageRejection } from '@/helpers/image_processing'
import { useAuthStore } from './auth'
import { useNoticesStore } from './notices'

/** Why a file was refused when it was added (not an image, unreadable, too large…). */
type RefusalReason = ImageRejection | 'storage'

/** An image stored for a note, or why it was refused. */
export type AttachedImage =
  { id: string; reference: string; created: boolean } | { reason: RefusalReason | 'quota' }

/** Reason of a refusal, from what `AttachmentLibrary.add` threw. */
function refusalReason(error: unknown): RefusalReason | 'quota' {
  if (error instanceof AttachmentQuotaError) return 'quota'
  return error instanceof ImageRejectedError ? error.reason : 'storage'
}

export interface AttachmentsStartOverrides {
  transport?: AttachmentTransport
  codec?: ImageCodec
  uploader?: Partial<AttachmentUploaderOptions>
}

/** Every live text that may show an image: an image can be moved to another note, or to a template. */
async function readTexts(db: LocalDatabase): Promise<string[]> {
  const rows = [...(await db.notes.toArray()), ...(await db.templates.toArray())]
  return rows.filter((row) => row.deleted_at === null).map((row) => row.body)
}

/** Images the server refused, with the title of their note, read live from Dexie. */
async function readFailedUploads(db: LocalDatabase): Promise<FailedUpload[]> {
  const rows = await db.attachments.where('upload_state').equals('failed').toArray()
  const notes = await db.notes.bulkGet(rows.map((row) => row.note_id))
  // All the texts are read only for an image its own note, still there, no longer shows.
  const isMoved = rows.some((row, index) => {
    const note = notes[index]
    return note?.deleted_at === null && !citesAttachment(note.body, row.id)
  })
  return describeFailedUploads(rows, notes, isMoved ? await readTexts(db) : [])
}

/**
 * Images attached to notes (SPEC §8): adds them from files (paste, drop,
 * picker), shows them through object URLs of the locally cached files, and
 * runs the upload queue of the signed-in user.
 */
export const useAttachmentsStore = defineStore('attachments', () => {
  const notices = useNoticesStore()
  /** Files waiting to be sent, and files the server refused until the user retries. */
  const pendingCount = ref(0)
  const failedUploads = ref<FailedUpload[]>([])
  let library: AttachmentLibrary | null = null
  let uploader: AttachmentUploader | null = null
  let subscriptions: Subscription[] = []
  const objectUrls = new Map<string, Promise<string | null>>()
  /** URLs already resolved, readable at once (no flicker when the preview re-renders). */
  const resolvedUrls = new Map<string, string>()
  /** Mounted previews showing each attachment. */
  const holders = new Map<string, number>()

  function watchQueue(db: LocalDatabase): void {
    const pending = () => db.attachments.where('upload_state').equals('pending').count()
    subscriptions = [
      liveQuery(pending).subscribe({ next: (value) => (pendingCount.value = value) }),
      liveQuery(() => readFailedUploads(db)).subscribe({ next: (value) => (failedUploads.value = value) }),
    ]
  }

  /** Starts the upload queue of `userId` (the library store opened the database). */
  async function start(userId: string, overrides: AttachmentsStartOverrides = {}): Promise<void> {
    await stop()
    const db = useLocalDatabase()
    const transport = overrides.transport ?? attachmentTransportFor(userId)
    uploader = new AttachmentUploader({ db, userId, transport, ...overrides.uploader })
    const queue = uploader
    library = new AttachmentLibrary({
      db,
      userId,
      transport,
      codec: overrides.codec ?? browserImageCodec,
      limits: () => attachmentLimitsOf(useAuthStore().user),
      onChange: () => queue.kick(),
    })
    watchQueue(db)
    queue.start()
  }

  /** Stops the queue (logout); files and pending uploads stay in Dexie. */
  async function stop(): Promise<void> {
    for (const subscription of subscriptions) subscription.unsubscribe()
    subscriptions = []
    await uploader?.stop()
    evict([...objectUrls.keys()])
    holders.clear()
    uploader = null
    library = null
    pendingCount.value = 0
    failedUploads.value = []
    notices.dismiss('attachment')
  }

  /** Says which file was refused and why, until the user closes it. */
  function announceRefusal(reason: RefusalReason, filename: string): void {
    const text = i18n.global.t(`editor.image.notice.${reason}`, { filename })
    notices.show({ key: 'attachment', text, tone: 'error', duration: null })
  }

  /**
   * Stores one image file for a note (resized, queued for upload) and gives
   * its Markdown reference, or the reason it was refused. Raises no notice:
   * the caller says what happened (the editor's notice, the import report).
   */
  async function attachImage(
    noteId: string,
    file: File,
    options: AddAttachmentOptions = {}
  ): Promise<AttachedImage> {
    // The queue is not running (signed out, database closed): nothing can be stored.
    if (!library) return { reason: 'storage' }
    try {
      const { id, alt, created } = await library.add(noteId, file, options)
      return { id, reference: imageMarkdown(id, alt), created }
    } catch (error) {
      return { reason: refusalReason(error) }
    }
  }

  /**
   * Stores the image files for a note and returns the Markdown reference of
   * each one that was accepted; the others raise the notice.
   */
  async function addImages(noteId: string, files: readonly File[]): Promise<string[]> {
    const references: string[] = []
    for (const file of files) {
      const attached = await attachImage(noteId, file)
      if ('reference' in attached) references.push(attached.reference)
      // Never `quota` here: the editor does not ask for that check.
      else if (attached.reason !== 'quota') announceRefusal(attached.reason, file.name)
      // Without a queue no file can be stored: one notice says it.
      if (!library) break
    }
    return references
  }

  /** Sends the refused images again, at the user's request. */
  async function retryFailed(): Promise<void> {
    await uploader?.retry(failedUploads.value.map((item) => item.id))
  }

  /** Forgets the object URLs of these attachments (deleted here or by a pull) and revokes them. */
  function evict(ids: readonly string[]): void {
    for (const id of ids) {
      const url = objectUrls.get(id)
      objectUrls.delete(id)
      resolvedUrls.delete(id)
      holders.delete(id)
      void url?.then((value) => value && URL.revokeObjectURL(value))
    }
  }

  /** Deletes an attachment on this device and on the server (queued while offline). */
  async function remove(id: string): Promise<void> {
    evict([id])
    await library?.remove(id)
  }

  /** A mounted preview shows this attachment: its object URL stays valid until every holder released it. */
  function retain(id: string): void {
    holders.set(id, (holders.get(id) ?? 0) + 1)
  }

  /** The preview that retained `id` is gone; the last one out revokes the URL. */
  function release(id: string): void {
    const count = (holders.get(id) ?? 0) - 1
    if (count > 0) return void holders.set(id, count)
    holders.delete(id)
    evict([id])
  }

  /**
   * Object URL of an attachment's file (cached locally, downloaded on first
   * display), or null while it is neither stored here nor reachable.
   */
  function objectUrl(id: string): Promise<string | null> {
    const known = objectUrls.get(id)
    if (known) return known
    const url = (async () => {
      const blob = await library?.blob(id)
      if (!blob) return null
      const created = URL.createObjectURL(blob)
      resolvedUrls.set(id, created)
      return created
    })()
    objectUrls.set(id, url)
    // A miss is not remembered: the file may arrive (back online, pulled later).
    void url.then((value) => value === null && objectUrls.get(id) === url && objectUrls.delete(id))
    return url
  }

  /** Object URL already created for an attachment, or null. */
  function cachedObjectUrl(id: string): string | null {
    return resolvedUrls.get(id) ?? null
  }

  /** The file of an attachment (cached here, or downloaded), or null when unreachable. */
  async function file(id: string): Promise<Blob | null> {
    return (await library?.blob(id)) ?? null
  }

  /** The file of an attachment this account has, under its name; null for an unknown, deleted or unreachable one. */
  async function namedFile(id: string): Promise<File | null> {
    const known = await library?.get(id)
    if (!known || known.deleted_at !== null) return null
    const blob = await file(id)
    return blob && new File([blob], known.filename, { type: known.mime_type })
  }

  /**
   * Files of the images shown by exported notes, by id: those of this device
   * first, then the others from the server. An image out of reach is left out.
   */
  function archiveFiles(ids: readonly string[]): Promise<Map<string, ArchivedAttachment>> {
    return collectAttachments(ids, {
      stored: async (id) => (await library?.storedBlob(id)) ?? null,
      download: file,
      filename: async (id) => (await library?.get(id))?.filename ?? null,
      sizeBytes: async (id) => (await library?.get(id))?.size_bytes ?? null,
    })
  }

  /** The file as a `data:` URI, for exports. */
  async function dataUri(id: string): Promise<string | null> {
    const blob = await library?.blob(id)
    // The type ends up in the exported HTML: only what the server accepts.
    return blob && isAttachmentMimeType(blob.type) ? blobToDataUri(blob) : null
  }

  return {
    pendingCount,
    failedUploads,
    retryFailed,
    start,
    stop,
    attachImage,
    addImages,
    remove,
    evict,
    retain,
    release,
    objectUrl,
    cachedObjectUrl,
    file,
    namedFile,
    archiveFiles,
    dataUri,
  }
})
