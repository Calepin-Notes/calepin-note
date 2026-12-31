import { createHash } from 'node:crypto'
import type { Readable } from 'node:stream'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { DateTime } from 'luxon'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import {
  appRevisionAuthor,
  detectImageMimeType,
  isAttachmentMimeType,
  type AttachmentMimeType,
} from '@calepin/shared'
import type User from '#models/user'
import Attachment from '#models/attachment'
import Note from '#models/note'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import RealtimeService from '#services/realtime_service'
import PlanService from '#services/plan_service'
import AttachmentStorage from '#services/attachment_storage'
import { readLimited } from '#helpers/request_body'
import { isUniqueViolation } from '#helpers/pg_errors'
import {
  AttachmentChecksumMismatchError,
  AttachmentConflictError,
  AttachmentNotFoundError,
  AttachmentQuotaExceededError,
  AttachmentTooLargeError,
  AttachmentUnsupportedTypeError,
} from '#exceptions/attachment_errors'
import type { AttachmentFile } from '#types/attachments'

/** What a client announces with an upload (already validated). */
export interface AttachmentUploadInput {
  id: string
  noteId: string
  filename: string
  /** Media type of the request, parameters dropped; null when absent. */
  mimeType: string | null
  /** Hexadecimal SHA-256 announced by the client. */
  sha256: string
  /** The request body, read here with the size limit. */
  stream: Readable
  /** `Content-Length` of the request, when sent. */
  contentLength: number | null
  /** Tab that sent it, echoed in the real-time signal. */
  origin?: string
}

export interface StoredAttachment {
  attachment: Attachment
  /** False when the same file had already been stored (idempotent re-upload). */
  created: boolean
}

interface ValidatedFile {
  bytes: Buffer
  mimeType: AttachmentMimeType
  sha256: string
}

/**
 * Attachments (SPEC §5, phase 9): image files of notes. Metadata rows are
 * written like any synced row (same lock, revision and `sync_seq`), the
 * bytes go to `AttachmentStorage`.
 */
@inject()
export default class AttachmentService {
  constructor(
    private writer: EntityWriteService,
    private storage: AttachmentStorage,
    private realtime: RealtimeService,
    private plans: PlanService
  ) {}

  /**
   * Stores an uploaded file. Idempotent: the same id with the same SHA-256
   * answers with the stored row (and restores the file if it went missing),
   * which is how a client resumes after a cut. Checks, in order: declared
   * type, size, magic bytes, SHA-256, then under the user's lock the note,
   * id conflicts and the quota.
   *
   * @throws AttachmentUnsupportedTypeError, AttachmentTooLargeError,
   * AttachmentChecksumMismatchError, AttachmentNotFoundError (note or id
   * of someone else), AttachmentConflictError, AttachmentQuotaExceededError
   */
  async store(user: User, input: AttachmentUploadInput): Promise<StoredAttachment> {
    const maxBytes = this.plans.maxAttachmentBytes(user)
    this.assertAcceptable(input, maxBytes)
    const file = await this.readFile(input, maxBytes)
    const stored = await this.writer.transaction(user.id, (trx) =>
      this.storeInTransaction(trx, user, input, file)
    )
    if (stored.created) {
      this.realtime.notify(
        user.id,
        input.origin ? { type: 'changed', origin: input.origin } : { type: 'changed' }
      )
    }
    return stored
  }

  /**
   * Same checks and writes as `store`, inside a transaction that already
   * holds the user's lock (`EntityWriteService.transaction`): the MCP tools
   * run their whole call, activity row included, in one. No real-time
   * signal: the caller sends it once its transaction commits.
   *
   * @throws the errors of `store`
   */
  async storeWithin(
    trx: TransactionClientContract,
    user: User,
    input: AttachmentUploadInput
  ): Promise<StoredAttachment> {
    const maxBytes = this.plans.maxAttachmentBytes(user)
    this.assertAcceptable(input, maxBytes)
    const file = await this.readFile(input, maxBytes)
    return this.storeInTransaction(trx, user, input, file)
  }

  /**
   * A live attachment of the user with its bytes.
   *
   * @throws AttachmentNotFoundError when missing, deleted, foreign or lost on disk
   */
  async read(user: User, id: string): Promise<AttachmentFile> {
    return this.readOfOwner(user.id, id)
  }

  /**
   * A live attachment of an owner with its bytes; with `noteId`, only when
   * it is attached to that note (public links serve the images of the
   * shared note only).
   *
   * @throws AttachmentNotFoundError when missing, deleted, foreign, of
   * another note or lost on disk
   */
  async readOfOwner(ownerId: string, id: string, noteId?: string): Promise<AttachmentFile> {
    const attachment = await new OwnedRepository(Attachment, ownerId).find(id)
    if (!attachment || attachment.deletedAt) throw new AttachmentNotFoundError()
    if (noteId !== undefined && attachment.noteId !== noteId) throw new AttachmentNotFoundError()
    const bytes = await this.storage.read(ownerId, id)
    if (!bytes) {
      logger.warn({ userId: ownerId, attachmentId: id }, 'attachment file missing on disk')
      throw new AttachmentNotFoundError()
    }
    return { attachment, bytes }
  }

  /**
   * Soft-deletes an attachment (other devices see `deleted_at` on their next
   * pull) and removes its file once the change is committed.
   *
   * @throws AttachmentNotFoundError when missing, deleted or foreign
   */
  async remove(user: User, id: string, origin?: string): Promise<void> {
    await this.writer.transaction(user.id, async (trx) => {
      const repository = new OwnedRepository(Attachment, user.id, trx)
      const attachment = await repository.find(id)
      if (!attachment || attachment.deletedAt) throw new AttachmentNotFoundError()
      await this.setDeletedAt(repository, attachment, DateTime.now())
    })
    await this.storage.remove(user.id, id).catch((error: unknown) => {
      logger.error({ err: error, userId: user.id }, 'attachment cleanup failed')
    })
    this.realtime.notify(user.id, origin ? { type: 'changed', origin } : { type: 'changed' })
  }

  /**
   * Soft-deletes the live attachments of a note that was just deleted (sync
   * tombstone), stamped with the note's own `deleted_at` so that
   * `restoreForNote` can tell them from attachments deleted on their own.
   * The files stay on disk: a later accepted mutation may bring the note
   * back (a modification wins over a delete, docs/sync-protocol.md), and
   * `AttachmentPurgeService` removes them after its window. Call it inside the write
   * transaction of the note. Only the sync push path deletes notes for good
   * and calls this: the MCP `trash_note` just moves a note to the trash, its
   * attachments stay.
   */
  async softDeleteForNote(
    trx: TransactionClientContract,
    ownerId: string,
    noteId: string,
    deletedAt: DateTime
  ): Promise<void> {
    const repository = new OwnedRepository(Attachment, ownerId, trx)
    const attachments = await repository
      .query()
      .where('attachments.note_id', noteId)
      .whereNull('attachments.deleted_at')
    // One at a time: they share the transaction's connection.
    for (const attachment of attachments) {
      await this.setDeletedAt(repository, attachment, deletedAt)
    }
  }

  /**
   * Brings back the attachments tombstoned by `softDeleteForNote` when the
   * note was deleted at `deletedAt` (matched on that exact stamp): the ones
   * deleted on their own keep their own date and stay deleted.
   */
  async restoreForNote(
    trx: TransactionClientContract,
    ownerId: string,
    noteId: string,
    deletedAt: DateTime
  ): Promise<void> {
    const repository = new OwnedRepository(Attachment, ownerId, trx)
    const attachments = await repository
      .query()
      .where('attachments.note_id', noteId)
      .where('attachments.deleted_at', deletedAt.toSQL({ includeOffset: true })!)
    for (const attachment of attachments) {
      await this.setDeletedAt(repository, attachment, null)
    }
  }

  /**
   * Removes every attachment row and file of a user: called by the purge
   * of a deleted account (`AccountDeletionService.purgeDue`).
   */
  async deleteAllForUser(userId: string): Promise<void> {
    await new OwnedRepository(Attachment, userId).query().delete()
    await this.storage.removeUser(userId)
  }

  private setDeletedAt(
    repository: OwnedRepository<typeof Attachment>,
    attachment: Attachment,
    deletedAt: DateTime | null
  ) {
    return this.writer.update(repository, attachment, {
      attributes: { deletedAt },
      author: appRevisionAuthor,
    })
  }

  /** The declared type and size, checked before reading the body. */
  private assertAcceptable(input: AttachmentUploadInput, maxBytes: number): void {
    if (!isAttachmentMimeType(input.mimeType)) {
      throw new AttachmentUnsupportedTypeError()
    }
    const length = input.contentLength
    if (length !== null && (!Number.isFinite(length) || length < 0)) {
      throw new AttachmentTooLargeError('Invalid Content-Length')
    }
    if (length !== null && length > maxBytes) {
      throw this.tooLarge(maxBytes)
    }
  }

  private tooLarge(maxBytes: number): AttachmentTooLargeError {
    return new AttachmentTooLargeError(`An attachment is at most ${maxBytes} bytes`)
  }

  /** Bytes within the limit, of the declared type, matching the announced hash. */
  private async readFile(input: AttachmentUploadInput, maxBytes: number): Promise<ValidatedFile> {
    const bytes = await readLimited(input.stream, maxBytes)
    if (!bytes) throw this.tooLarge(maxBytes)
    const detected = detectImageMimeType(bytes)
    if (!detected || detected !== input.mimeType) throw new AttachmentUnsupportedTypeError()
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    if (sha256 !== input.sha256.toLowerCase()) throw new AttachmentChecksumMismatchError()
    return { bytes, mimeType: detected, sha256 }
  }

  private async storeInTransaction(
    trx: TransactionClientContract,
    owner: User,
    input: AttachmentUploadInput,
    file: ValidatedFile
  ): Promise<StoredAttachment> {
    const ownerId = owner.id
    const repository = new OwnedRepository(Attachment, ownerId, trx)
    const existing = await repository.find(input.id)
    if (existing) {
      return this.resume(ownerId, existing, { ...file, noteId: input.noteId })
    }
    await this.assertCanCreate({ trx, owner, input, file })
    const attachment = await this.createRow(repository, input, file)
    await this.storage.write(ownerId, input.id, file.bytes)
    // The file is new (the id was free): a rollback must not leave it orphaned.
    trx.on('rollback', () => {
      void this.storage.remove(ownerId, input.id).catch((error: unknown) => {
        logger.error({ err: error, userId: ownerId }, 'attachment cleanup failed')
      })
    })
    return { attachment, created: true }
  }

  /**
   * Inserts the row. Ids are global primary keys while the lock is per user:
   * two users creating the same id at once both pass the `idTaken` check and
   * the loser hits the unique violation. Same answer as a taken id: 404.
   */
  private async createRow(
    repository: OwnedRepository<typeof Attachment>,
    input: AttachmentUploadInput,
    file: ValidatedFile
  ): Promise<Attachment> {
    try {
      return await this.writer.create(repository, {
        attributes: {
          id: input.id,
          noteId: input.noteId,
          filename: input.filename,
          mimeType: file.mimeType,
          sizeBytes: file.bytes.length,
          sha256: file.sha256,
        },
        author: appRevisionAuthor,
      })
    } catch (error) {
      if (isUniqueViolation(error)) throw new AttachmentNotFoundError()
      throw error
    }
  }

  /** Same id again: the same file is a retry, another one a conflict. */
  private async resume(
    ownerId: string,
    existing: Attachment,
    file: ValidatedFile & { noteId: string }
  ): Promise<StoredAttachment> {
    const { noteId } = file
    if (existing.deletedAt || existing.sha256 !== file.sha256 || existing.noteId !== noteId) {
      throw new AttachmentConflictError()
    }
    if (!(await this.storage.exists(ownerId, existing.id))) {
      await this.storage.write(ownerId, existing.id, file.bytes)
    }
    return { attachment: existing, created: false }
  }

  private async assertCanCreate(context: {
    trx: TransactionClientContract
    owner: User
    input: AttachmentUploadInput
    file: ValidatedFile
  }): Promise<void> {
    const { trx, owner, input, file } = context
    const ownerId = owner.id
    const repository = new OwnedRepository(Attachment, ownerId, trx)
    const note = await new OwnedRepository(Note, ownerId, trx).find(input.noteId)
    if (!note || note.deletedAt || (await repository.idTaken(input.id))) {
      throw new AttachmentNotFoundError()
    }
    const used = await this.usedBytes(repository)
    if (used + file.bytes.length > this.plans.storageQuotaBytes(owner)) {
      throw new AttachmentQuotaExceededError()
    }
  }

  private async usedBytes(repository: OwnedRepository<typeof Attachment>): Promise<number> {
    const row = await repository
      .query()
      .clearSelect()
      .whereNull('attachments.deleted_at')
      .sum('attachments.size_bytes as total')
      .first()
    return Number(row?.$extras.total ?? 0)
  }
}
