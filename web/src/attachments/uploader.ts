import { brand } from '@calepin/shared/brand'
import { attachmentErrorCodes, type Attachment } from '@calepin/shared'
import type { AttachmentTransport } from '@/api/attachments'
import { ApiError } from '@/api/errors'
import type { LocalAttachment, LocalDatabase } from '@/db/database'
import {
  classifyUploadError,
  maxChecksumRetries,
  maxMissingNoteAttempts,
  stopsUploadPass,
  waitingNoteDelay,
} from '@/helpers/attachment_upload'
import { isPendingCreation } from '@/helpers/sync_batch'
import { requestedWait } from '@/helpers/sync_errors'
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

/** Notes of these files the server has never received, and that the sync still has to send. */
async function unsentNotes(db: LocalDatabase, files: readonly LocalAttachment[]): Promise<Set<string>> {
  const ids = [...new Set(files.map((file) => file.note_id))]
  if (ids.length === 0) return new Set()
  const summaries = await db.note_summaries.bulkGet(ids)
  const created = summaries.flatMap((note) => (isPendingCreation(note) && note ? [note.id] : []))
  const queued = await db.outbox
    .where('[entity+id]')
    .anyOf(created.map((id) => ['notes', id]))
    .toArray()
  return new Set(queued.map((entry) => entry.id))
}

/**
 * Sends the files kept in Dexie to the server, outside the sync mutation
 * queue (docs/sync-protocol.md, pièces jointes): every `pending` attachment
 * is `PUT` whole, then the queued deletions are `DELETE`d. A cut connection
 * stops the run, and so does a 429, whose `Retry-After` nothing but the user
 * cuts short; a server error or a missing note only puts that file on its own
 * exponential backoff (the others go on); the whole file is sent again. A file
 * whose note is still in the sync queue is not sent at all, however long that
 * takes (a large import): the server would refuse it.
 * The queue is read from Dexie, so it survives a reload. One run at a time
 * across tabs (Web Locks).
 */
export class AttachmentUploader {
  private failures = 0
  /** No planned pass before this time (the server asked to wait). */
  private heldUntil = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private running: Promise<void> | null = null
  private rerun = false
  /** Passes in a row that left files behind because their note was still to be sent. */
  private waits = 0
  private halted = false
  private stopped = true
  /** Failed attempts per file, and the files waiting out their own backoff. */
  private readonly attempts = new Map<string, number>()
  private readonly cooling = new Set<string>()
  private readonly coolTimers = new Set<ReturnType<typeof setTimeout>>()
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
    this.coolTimers.forEach((timer) => clearTimeout(timer))
    this.coolTimers.clear()
    this.cooling.clear()
    this.heldUntil = 0
    await this.running?.catch(() => undefined)
  }

  /** A file was stored or deleted here: send it soon (not while backing off). */
  kick(): void {
    if (this.failures === 0) this.schedule(this.options.kickDelayMs ?? 0)
  }

  /**
   * The user asks for the refused files (`ids`) again: they go back to the
   * queue, which runs at once, even while backing off or held by a 429.
   */
  async retry(ids: readonly string[]): Promise<void> {
    await this.options.db.attachments
      .where('id')
      .anyOf([...ids])
      .and((row) => row.upload_state === 'failed')
      .modify({ upload_state: 'pending' })
    this.failures = 0
    this.heldUntil = 0
    this.schedule(0)
  }

  /** Replaces the planned pass by one in `requestedMs`, or at the end of the wait the server asked for. */
  private schedule(requestedMs: number): void {
    if (this.stopped || this.halted) return
    const delay = Math.max(requestedMs, this.heldUntil - Date.now())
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
      // A pass already planned (a new file) is sooner: it looks at the waiting ones too.
      if (this.waits > 0 && !this.timer) this.schedule(waitingNoteDelay(this.waits))
    } catch (error) {
      this.handleFailure(error)
    }
  }

  private handleFailure(error: unknown): void {
    if (classifyUploadError(error) === 'halt') {
      this.halted = true
      return
    }
    this.failures += 1
    const wait = requestedWait(error)
    if (wait > 0) this.heldUntil = Date.now() + wait
    this.schedule(wait || backoffDelay(this.failures))
  }

  /** Throws only what stops the whole queue (network down, session lost, too many requests); a file's own failure is handled per file. */
  private async pass(): Promise<void> {
    await this.sendDeletions()
    const pending = await this.options.db.attachments.where('upload_state').equals('pending').toArray()
    const unsent = await unsentNotes(this.options.db, pending)
    this.waits = unsent.size > 0 ? this.waits + 1 : 0
    for (const attachment of pending) {
      if (this.stopped) return
      if (unsent.has(attachment.note_id)) continue
      if (this.cooling.has(attachment.id)) continue
      await this.upload(attachment)
    }
  }

  private async sendDeletions(): Promise<void> {
    const { db } = this.options
    for (const { id } of await db.attachment_deletions.toArray()) {
      if (this.stopped) return
      await this.deleteRemote(id)
      await db.attachment_deletions.delete(id)
    }
  }

  /**
   * `DELETE`; a file already gone on the server counts as deleted, and a
   * refusal for good (400, 403, 409) is dropped so that it does not block the
   * queue. Only the network, the server or the session stop the pass.
   */
  private async deleteRemote(id: string): Promise<void> {
    try {
      await this.options.transport.remove(id)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return
      if (classifyUploadError(error) !== 'failed') throw error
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
      if (this.stopped) return
      this.attempts.delete(attachment.id)
      await this.settleUploaded(attachment.id, stored)
    } catch (error) {
      if (this.stopped) return
      await this.onUploadError(attachment, error)
    }
  }

  /** Marks the file uploaded, unless it was deleted while the `PUT` was in flight: then the `DELETE` goes out now. */
  private async settleUploaded(id: string, stored: Attachment | null | undefined): Promise<void> {
    const { db } = this.options
    if (await db.attachment_deletions.get(id)) {
      await this.deleteRemote(id)
      await db.attachment_deletions.delete(id)
      return
    }
    await db.attachments.update(id, {
      upload_state: 'uploaded',
      ...(stored
        ? { revision: stored.revision, sync_seq: stored.sync_seq, updated_at: stored.updated_at }
        : {}),
    })
  }

  private async onUploadError(attachment: LocalAttachment, error: unknown): Promise<void> {
    if (stopsUploadPass(error)) throw error
    const { id } = attachment
    if (classifyUploadError(error) === 'failed' && !this.isChecksumRetry(id, error))
      return this.setState(id, 'failed')
    const count = (this.attempts.get(id) ?? 0) + 1
    this.attempts.set(id, count)
    if (error instanceof ApiError && error.status === 404) return this.onNoteMissing(attachment, count)
    this.coolDown(id, count)
  }

  /** The note is not on the server (yet): wait while it can still arrive, otherwise let go of the file. */
  private async onNoteMissing(attachment: LocalAttachment, count: number): Promise<void> {
    const { db } = this.options
    const { id, note_id: noteId } = attachment
    if (!(await db.notes.get(noteId))) return this.discard(id)
    if (await db.sync_failures.get(['notes', noteId])) return this.setState(id, 'failed')
    if (count > maxMissingNoteAttempts) return this.setState(id, 'failed')
    this.coolDown(id, count)
  }

  private async discard(id: string): Promise<void> {
    const { db } = this.options
    this.attempts.delete(id)
    await db.transaction('rw', db.attachments, db.attachment_blobs, async () => {
      await db.attachment_blobs.delete(id)
      await db.attachments.delete(id)
    })
  }

  /**
   * Leaves this file out of the passes for a backoff; the others go on. When
   * the whole queue is waiting by then, its next pass takes the file.
   */
  private coolDown(id: string, count: number): void {
    this.cooling.add(id)
    const timer = setTimeout(() => {
      this.coolTimers.delete(timer)
      this.cooling.delete(id)
      const isWaiting = this.failures > 0 || Date.now() < this.heldUntil
      if (!isWaiting) void this.run()
    }, backoffDelay(count))
    this.coolTimers.add(timer)
  }

  /** Damaged bytes (422) get a few new attempts before they are a definitive refusal. */
  private isChecksumRetry(id: string, error: unknown): boolean {
    if (!(error instanceof ApiError) || error.code !== attachmentErrorCodes.checksumMismatch) return false
    return (this.attempts.get(id) ?? 0) < maxChecksumRetries
  }

  private async setState(id: string, state: LocalAttachment['upload_state']): Promise<void> {
    if (state === 'failed') this.attempts.delete(id)
    await this.options.db.attachments.update(id, { upload_state: state })
  }
}
