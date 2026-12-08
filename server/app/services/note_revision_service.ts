import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { maxNoteRevisions, userRevisionAuthor } from '@calepin/shared'
import type User from '#models/user'
import Note from '#models/note'
import NoteRevision from '#models/note_revision'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import { NoteNotFoundError, NoteRevisionNotFoundError } from '#exceptions/note_errors'

/**
 * History of a note (SPEC §5, §9): listing and restoring revisions. A note
 * that is missing, deleted or owned by someone else answers 404.
 */
@inject()
export default class NoteRevisionService {
  constructor(private writer: EntityWriteService) {}

  /**
   * The latest revisions of a note, newest first.
   */
  async list(user: User, noteId: string): Promise<NoteRevision[]> {
    await this.findLiveNote(user.id, noteId)
    return new OwnedRepository(NoteRevision, user.id)
      .query()
      .where('note_revisions.note_id', noteId)
      .orderBy('note_revisions.revision', 'desc')
      .orderBy('note_revisions.created_at', 'desc')
      .limit(maxNoteRevisions)
  }

  /**
   * Rewrites the note's title and body with those of a revision, through
   * the sync write path: new revision, new `sync_seq`, new history row.
   */
  async restore(user: User, noteId: string, revisionId: string): Promise<Note> {
    return this.writer.transaction(user.id, async (trx) => {
      const note = await this.findLiveNote(user.id, noteId, trx)
      const revision = await new OwnedRepository(NoteRevision, user.id, trx)
        .query()
        .where('note_revisions.note_id', noteId)
        .where('note_revisions.id', revisionId)
        .first()
      if (!revision) {
        throw new NoteRevisionNotFoundError()
      }
      return this.writer.update(new OwnedRepository(Note, user.id, trx), note, {
        attributes: { title: revision.title, body: revision.body, updatedAt: DateTime.now() },
        author: userRevisionAuthor,
        forceHistory: true,
      })
    })
  }

  private async findLiveNote(
    ownerId: string,
    noteId: string,
    trx?: TransactionClientContract
  ): Promise<Note> {
    const notes = new OwnedRepository(Note, ownerId, trx)
    const note = await notes.query().where('notes.id', noteId).whereNull('notes.deleted_at').first()
    if (!note) {
      throw new NoteNotFoundError()
    }
    return note
  }
}
