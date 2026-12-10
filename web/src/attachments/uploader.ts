import { brand } from '@calepin/shared/brand'
import { attachmentErrorCodes } from '@calepin/shared'
import type { AttachmentTransport } from '@/api/attachments'
import { ApiError } from '@/api/errors'
import type { LocalAttachment, LocalDatabase } from '@/db/database'
import { classifyUploadError, maxChecksumRetries, type UploadFailure } from '@/helpers/attachment_upload'
import { backoffDelay } from '@/helpers/sync_timing'
import { withExclusiveLock, type LockManagerLike } from '@/sync/lock'

export interface AttachmentUploaderOptions {
  db: LocalDatabase
  userId: string
  transport: AttachmentTransport
  /** Web Locks (default: the browser's, if any). */
  locks?: LockManagerLike | null
  /** Delay before a first run once something was written, in ms. */
  kickDelayMs?: number
}

/**
 * Sends the files kept in Dexie to the server, outside the sync mutation
 * queue (docs/sync-protocol.md, pièces jointes): every `pending` attachment
 * is `PUT` whole, then the queued deletions are `DELETE`d. A cut connection
 * or a server error stops the run and retries the whole file after an
 * exponential backoff; the queue is read from Dexie, so it survives a
 * reload. One run at a time across tabs (Web Locks).
 */
export class AttachmentUploader {
  private failures = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private running: Promise<void> | null = null
  private rerun = false
  private halted = false
  private stopped = true
  private readonly checksumRetries = new Map<string, number>()
  private readonly onOnline = () => {
    this.failures = 0
    this.schedule(0)
  }

  constructor(private readonly options: AttachmentUploaderOptions) {}

  get lockName(): string {
    return `${brand.slug}-attachments-${this.options.userId}`
  }

  /** Listens for the network coming back and runs a first pass. */
  start(): void {
    this.stopped = false
    this.halted = false
    globalThis.window?.addEventListener('online', this.onOnline)
    this.schedule(0)
  }

  async stop(): Promise<void> {
    this.stopped = true
    globalThis.window?.removeEventListener('online', this.onOnline)
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    await this.running?.catch(() => undefined)
  }

  /** A file was stored or deleted here: send it soon (not while backing off). */
  kick(): void {
    if (this.failures === 0) this.schedule(this.options.kickDelayMs ?? 0)
  }

  private schedule(delay: number): void {
    if (this.stopped || this.halted) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      void this.run()
    }, delay)
  }

  /** One pass over the queue; a pass requested meanwhile runs right after. */
  run(): Promise<void> {
    if (this.stopped || this.halted) return Promise.resolve()
    if (this.running) {
      this.rerun = true
      return this.running
    }
    this.running = this.locked().finally(() => {
      this.running = null
      if (this.rerun) {
        this.rerun = false
        this.schedule(0)
      }
    })
    return this.running
  }

  private async locked(): Promise<void> {
    try {
      const outcome = await withExclusiveLock(this.lockName, () => this.pass(), this.options.locks)
      // Another tab holds the lock: it sends what we wrote; look again later.
      if (!outcome.acquired) return this.schedule(backoffDelay(1))
      this.failures = 0
    } catch (error) {
      this.handleFailure(classifyUploadError(error))
    }
  }

  private handleFailure(failure: UploadFailure): void {
    if (failure === 'halt') {
      this.halted = true
      return
    }
    this.failures += 1
    this.schedule(backoffDelay(this.failures))
  }

  /** Throws the error that stopped the pass (the caller backs off or halts). */
  private async pass(): Promise<void> {
    await this.sendDeletions()
    const pending = await this.options.db.attachments.where('upload_state').equals('pending').toArray()
    for (const attachment of pending) {
      if (this.stopped) return
      await this.upload(attachment)
    }
  }

  private async sendDeletions(): Promise<void> {
    const { db, transport } = this.options
    for (const { id } of await db.attachment_deletions.toArray()) {
      if (this.stopped) return
      try {
        await transport.remove(id)
      } catch (error) {
        // Already gone on the server: the goal is reached.
        if (!(error instanceof ApiError && error.status === 404)) throw error
      }
      await db.attachment_deletions.delete(id)
    }
  }

  private async upload(attachment: LocalAttachment): Promise<void> {
    const { db, transport } = this.options
    const file = await db.attachment_blobs.get(attachment.id)
    if (!file) return void (await this.setState(attachment.id, 'failed'))
    try {
      const stored = await transport.upload(attachment.id, file.blob, {
        noteId: attachment.note_id,
        filename: attachment.filename,
        sha256: attachment.sha256,
      })
      this.checksumRetries.delete(attachment.id)
      await db.attachments.update(attachment.id, {
        upload_state: 'uploaded',
        ...(stored
          ? { revision: stored.revision, sync_seq: stored.sync_seq, updated_at: stored.updated_at }
          : {}),
      })
    } catch (error) {
      if (this.isDefinitive(attachment.id, error)) return void (await this.setState(attachment.id, 'failed'))
      throw error
    }
  }

  /** A refusal that no retry changes; damaged bytes (422) get a few new attempts first. */
  private isDefinitive(id: string, error: unknown): boolean {
    if (classifyUploadError(error) !== 'failed') return false
    if (!(error instanceof ApiError) || error.code !== attachmentErrorCodes.checksumMismatch) return true
    const attempts = (this.checksumRetries.get(id) ?? 0) + 1
    this.checksumRetries.set(id, attempts)
    return attempts > maxChecksumRetries
  }

  private async setState(id: string, state: LocalAttachment['upload_state']): Promise<void> {
    await this.options.db.attachments.update(id, { upload_state: state })
  }
}
