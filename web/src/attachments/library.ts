import type { LocalDatabase, LocalAttachment } from '@/db/database'
import { freeAttachmentLimits, type AttachmentLimits, type AttachmentMimeType } from '@calepin/shared'
import type { AttachmentTransport } from '@/api/attachments'
import { newId, nowIso } from '@/helpers/clock'
import {
  altFromFilename,
  attachmentFilename,
  processImage,
  type ImageCodec,
} from '@/helpers/image_processing'
import { sha256Hex } from '@/helpers/sha256'

export interface AttachmentLibraryOptions {
  db: LocalDatabase
  userId: string
  transport: AttachmentTransport
  codec: ImageCodec
  /** What the plan of the account allows, read at each addition (the free plan by default). */
  limits?: () => AttachmentLimits
  /** Called after a local write that the upload queue must pick up. */
  onChange?: () => void
  now?: () => string
  newId?: () => string
}

export interface AddedAttachment {
  id: string
  /** Alt text proposed for the Markdown reference. */
  alt: string
  /** False when `reuseSame` found the same file on the note: nothing was stored. */
  created: boolean
}

export interface AddAttachmentOptions {
  /**
   * Refuses the file (`AttachmentQuotaError`) when the account would hold
   * more than the server stores: for bulk additions (import), which must not
   * queue files the server will refuse one by one.
   */
  withinQuota?: boolean
  /**
   * Gives back the note's live attachment holding the same (processed)
   * bytes instead of storing them twice: for scripts, whose retried calls
   * must not pile up copies (as `add_attachment` of the MCP server).
   */
  reuseSame?: boolean
}

/** The account's attachments would outgrow the storage of its plan. */
export class AttachmentQuotaError extends Error {
  constructor() {
    super('Attachment quota exceeded')
  }
}

/**
 * Attachments of one user on this device (SPEC §8, phase 9): creating one
 * stores the (resized) file and its metadata in Dexie at once, so the note
 * shows it offline; the upload queue sends it later. Files of other devices
 * are downloaded on first display and cached.
 */
export class AttachmentLibrary {
  private readonly downloads = new Map<string, Promise<Blob | null>>()

  constructor(private readonly options: AttachmentLibraryOptions) {}

  private get limits(): AttachmentLimits {
    return this.options.limits?.() ?? freeAttachmentLimits
  }

  /** Resizes and stores an image for a note; rejects with `ImageRejectedError` for a file that is no image. */
  async add(noteId: string, file: File, options: AddAttachmentOptions = {}): Promise<AddedAttachment> {
    const { db, userId } = this.options
    const processed = await processImage(file, this.options.codec, this.limits.maxFileBytes)
    const sha256 = await sha256Hex(processed.blob)
    const same = options.reuseSame ? await this.sameFile(noteId, sha256) : undefined
    if (same) return { id: same.id, alt: altFromFilename(file.name), created: false }
    const now = (this.options.now ?? nowIso)()
    const id = (this.options.newId ?? newId)()
    const mime = processed.blob.type as AttachmentMimeType
    const row: LocalAttachment = {
      id,
      user_id: userId,
      revision: 0,
      sync_seq: 0,
      created_at: now,
      updated_at: now,
      deleted_at: null,
      note_id: noteId,
      filename: attachmentFilename(file.name, mime),
      mime_type: mime,
      size_bytes: processed.blob.size,
      sha256,
      upload_state: 'pending',
    }
    // Duplicate and quota looked up inside the write: read-write transactions on these tables
    // run one after the other (across tabs too), so two calls at once see each other's file.
    const stored = await db.transaction('rw', db.attachments, db.attachment_blobs, async () => {
      const meanwhile = options.reuseSame ? await this.sameFile(noteId, sha256) : undefined
      if (meanwhile) return meanwhile
      if (options.withinQuota) await this.assertWithinQuota(processed.blob.size)
      await db.attachment_blobs.put({ id, blob: processed.blob })
      await db.attachments.put(row)
      return undefined
    })
    if (stored) return { id: stored.id, alt: altFromFilename(file.name), created: false }
    this.options.onChange?.()
    return { id, alt: altFromFilename(file.name), created: true }
  }

  /** A live attachment of the note holding these bytes (not one the server refused). */
  private async sameFile(noteId: string, sha256: string): Promise<LocalAttachment | undefined> {
    const rows = await this.options.db.attachments.where('note_id').equals(noteId).toArray()
    return rows.find(
      (row) => row.sha256 === sha256 && row.deleted_at === null && row.upload_state !== 'failed'
    )
  }

  /**
   * Counts what this device knows of the account (metadata of every device
   * is pulled), without the files the server already refused.
   */
  private async assertWithinQuota(size: number): Promise<void> {
    const rows = await this.options.db.attachments.toArray()
    const stored = rows
      .filter((row) => row.deleted_at === null && row.upload_state !== 'failed')
      .reduce((sum, row) => sum + row.size_bytes, 0)
    if (stored + size > this.limits.storageQuotaBytes) throw new AttachmentQuotaError()
  }

  /**
   * Deletes an attachment here and queues its `DELETE`; the file is gone
   * from the device at once. Unknown ids are queued too (a file this device
   * never pulled).
   */
  async remove(id: string): Promise<void> {
    const { db } = this.options
    await db.transaction('rw', db.attachments, db.attachment_blobs, db.attachment_deletions, async () => {
      await db.attachment_blobs.delete(id)
      await db.attachments.delete(id)
      await db.attachment_deletions.put({ id })
    })
    this.options.onChange?.()
  }

  /** The file already on this device, or null: never goes to the network. */
  async storedBlob(id: string): Promise<Blob | null> {
    return (await this.options.db.attachment_blobs.get(id))?.blob ?? null
  }

  /**
   * The file of an attachment: the cached one, or downloaded then cached
   * (null when the device is offline, the server does not know it, or it is deleted).
   * Concurrent calls for one id share one download.
   */
  async blob(id: string): Promise<Blob | null> {
    const { db } = this.options
    const stored = await this.storedBlob(id)
    if (stored) return stored
    if (await db.attachment_deletions.get(id)) return null
    // A tombstone pulled from the server: nothing to download, now or at the next display.
    if ((await db.attachments.get(id))?.deleted_at) return null
    const running = this.downloads.get(id)
    if (running) return running
    const download = this.download(id).finally(() => this.downloads.delete(id))
    this.downloads.set(id, download)
    return download
  }

  private async download(id: string): Promise<Blob | null> {
    const { db, transport } = this.options
    try {
      const blob = await transport.download(id)
      // Deleted meanwhile (here, or another tab): do not bring the file back.
      if (await db.attachment_deletions.get(id)) return null
      await db.attachment_blobs.put({ id, blob })
      return blob
    } catch {
      return null
    }
  }

  /** Metadata of an attachment, when this device knows it. */
  get(id: string): Promise<LocalAttachment | undefined> {
    return this.options.db.attachments.get(id)
  }
}
