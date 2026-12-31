import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import { inject } from '@adonisjs/core'
import { v7 as uuidv7 } from 'uuid'
import { detectImageMimeType } from '@calepin/shared'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Attachment from '#models/attachment'
import OwnedRepository from '#services/owned_repository'
import AgentNoteService from '#services/agent_note_service'
import AttachmentService from '#services/attachment_service'
import type { AgentCaller } from '#types/agents'

/** What `add_attachment` stores. */
export interface AgentAttachmentInput {
  noteId: string
  filename: string
  bytes: Buffer
}

/** An attachment after a tool wrote it. */
export interface AgentAttachmentWrite {
  attachment: Attachment
  /** False when nothing new was stored. */
  created: boolean
}

/**
 * Attachments as the MCP tools read and write them (SPEC §10). Writes
 * run inside `EntityWriteService.transaction()`, reads in the transaction
 * `ToolRunner` gives them, outside the sync lock; the note must belong to
 * the token's user. The file itself goes through `AttachmentService` (same
 * type, size, magic-byte and quota checks as the apps' upload).
 */
@inject()
export default class AgentAttachmentService {
  constructor(
    private notes: AgentNoteService,
    private attachments: AttachmentService
  ) {}

  /**
   * The live attachments of a note, oldest first.
   *
   * @throws NoteNotFoundError when the note is missing, deleted or foreign
   */
  async list(
    trx: TransactionClientContract,
    userId: string,
    noteId: string
  ): Promise<Attachment[]> {
    const note = await this.notes.find(trx, userId, noteId)
    return new OwnedRepository(Attachment, userId, trx)
      .query()
      .where('attachments.note_id', note.id)
      .whereNull('attachments.deleted_at')
      .orderBy('attachments.created_at')
      .orderBy('attachments.id')
  }

  /**
   * An attachment of the user with its bytes.
   *
   * @throws AttachmentNotFoundError when missing, deleted, foreign or lost on disk
   */
  async read(caller: AgentCaller, id: string): Promise<{ attachment: Attachment; bytes: Buffer }> {
    return this.attachments.read(caller.user, id)
  }

  /**
   * Stores an image on a note. Idempotent: when the note already has a live
   * attachment with the same SHA-256, that one is returned (`created: false`)
   * and nothing is stored. The type comes from the bytes, never from the
   * agent. The note row is left alone (no revision bump, no `sync_seq`):
   * `agent_unread` is set by the body-writing tools.
   *
   * @throws NoteNotFoundError, AttachmentTooLargeError,
   * AttachmentUnsupportedTypeError, AttachmentQuotaExceededError
   */
  async add(
    trx: TransactionClientContract,
    caller: AgentCaller,
    input: AgentAttachmentInput
  ): Promise<AgentAttachmentWrite> {
    const note = await this.notes.find(trx, caller.user.id, input.noteId)
    const sha256 = createHash('sha256').update(input.bytes).digest('hex')
    const existing = await new OwnedRepository(Attachment, caller.user.id, trx)
      .query()
      .where('attachments.note_id', note.id)
      .where('attachments.sha256', sha256)
      .whereNull('attachments.deleted_at')
      .orderBy('attachments.created_at')
      .first()
    if (existing) return { attachment: existing, created: false }
    return this.attachments.storeWithin(trx, caller.user, {
      id: uuidv7(),
      noteId: note.id,
      filename: input.filename,
      mimeType: detectImageMimeType(input.bytes),
      sha256,
      stream: Readable.from([input.bytes]),
      contentLength: input.bytes.length,
    })
  }
}
