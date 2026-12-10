import { ref } from 'vue'
import { defineStore } from 'pinia'
import { liveQuery, type Subscription } from 'dexie'
import { attachmentTransportFor, type AttachmentTransport } from '@/api/attachments'
import { browserImageCodec } from '@/attachments/browser_codec'
import { AttachmentLibrary } from '@/attachments/library'
import { AttachmentUploader, type AttachmentUploaderOptions } from '@/attachments/uploader'
import type { LocalDatabase } from '@/db/database'
import { useLocalDatabase } from '@/db/session'
import { blobToDataUri } from '@/helpers/data_uri'
import { imageMarkdown } from '@/helpers/image_markdown'
import { ImageRejectedError, type ImageCodec, type ImageRejection } from '@/helpers/image_processing'

/** A file refused when it was added (not an image, unreadable, too large…). */
export interface AttachmentNotice {
  reason: ImageRejection | 'storage'
  filename: string
}

export interface AttachmentsStartOverrides {
  transport?: AttachmentTransport
  codec?: ImageCodec
  uploader?: Partial<AttachmentUploaderOptions>
}

/**
 * Images attached to notes (SPEC §8): adds them from files (paste, drop,
 * picker), shows them through object URLs of the locally cached files, and
 * runs the upload queue of the signed-in user.
 */
export const useAttachmentsStore = defineStore('attachments', () => {
  const notice = ref<AttachmentNotice | null>(null)
  /** Files waiting to be sent, and files the server refused for good. */
  const pendingCount = ref(0)
  const failedCount = ref(0)
  let library: AttachmentLibrary | null = null
  let uploader: AttachmentUploader | null = null
  let subscriptions: Subscription[] = []
  const objectUrls = new Map<string, Promise<string | null>>()
  /** URLs already resolved, readable at once (no flicker when the preview re-renders). */
  const resolvedUrls = new Map<string, string>()

  function watchQueue(db: LocalDatabase): void {
    const count = (state: 'pending' | 'failed') => () =>
      db.attachments.where('upload_state').equals(state).count()
    subscriptions = [
      liveQuery(count('pending')).subscribe({ next: (value) => (pendingCount.value = value) }),
      liveQuery(count('failed')).subscribe({ next: (value) => (failedCount.value = value) }),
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
    for (const url of objectUrls.values()) void url.then((value) => value && URL.revokeObjectURL(value))
    objectUrls.clear()
    resolvedUrls.clear()
    uploader = null
    library = null
    pendingCount.value = 0
    failedCount.value = 0
    notice.value = null
  }

  /**
   * Stores the image files for a note and returns the Markdown reference of
   * each one that was accepted; the others raise the notice.
   */
  async function addImages(noteId: string, files: readonly File[]): Promise<string[]> {
    if (!library) return []
    const references: string[] = []
    for (const file of files) {
      try {
        const { id, alt } = await library.add(noteId, file)
        references.push(imageMarkdown(id, alt))
      } catch (error) {
        notice.value = {
          reason: error instanceof ImageRejectedError ? error.reason : 'storage',
          filename: file.name,
        }
      }
    }
    return references
  }

  /** Deletes an attachment on this device and on the server (queued while offline). */
  async function remove(id: string): Promise<void> {
    const url = objectUrls.get(id)
    objectUrls.delete(id)
    resolvedUrls.delete(id)
    void url?.then((value) => value && URL.revokeObjectURL(value))
    await library?.remove(id)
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

  /** The file as a `data:` URI, for exports. */
  async function dataUri(id: string): Promise<string | null> {
    const blob = await library?.blob(id)
    return blob ? blobToDataUri(blob) : null
  }

  function dismissNotice(): void {
    notice.value = null
  }

  return {
    notice,
    pendingCount,
    failedCount,
    start,
    stop,
    addImages,
    remove,
    objectUrl,
    cachedObjectUrl,
    dataUri,
    dismissNotice,
  }
})
