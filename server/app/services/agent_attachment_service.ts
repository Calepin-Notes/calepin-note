import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import { inject } from '@adonisjs/core'
import { v7 as uuidv7 } from 'uuid'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Attachment from '#models/attachment'
import Note from '#models/note'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import AgentNoteService from '#services/agent_note_service'
import AttachmentService from '#services/attachment_service'
import { tokenAuthor } from '#services/agent_library_service'
import { detectImageMimeType } from '#helpers/image_signature'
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
 * Attachments as the MCP tools read and write them (SPEC §10). Every method
 * runs inside `EntityWriteService.transaction()`; the note must belong to
 * the token's user. The file itself goes through `AttachmentService` (same
 * type, size, magic-byte and quota checks as the apps' upload).
 */
@inject()
export default class AgentAttachmentService {
  constructor(
    private writer: EntityWriteService,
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
   * Stores an image on a note and marks the note as written by an agent.
   * The type comes from the bytes, never from the agent.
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
    const { attachment, created } = await this.attachments.storeWithin(trx, caller.user, {
      id: uuidv7(),
      noteId: note.id,
      filename: input.filename,
      mimeType: detectImageMimeType(input.bytes),
      sha256: createHash('sha256').update(input.bytes).digest('hex'),
      stream: Readable.from([input.bytes]),
      contentLength: input.bytes.length,
    })
    await this.writer.update(new OwnedRepository(Note, caller.user.id, trx), note, {
      attributes: { agentUnread: true },
      author: tokenAuthor(caller),
    })
    return { attachment, created }
  }
}
