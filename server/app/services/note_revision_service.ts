import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { appRevisionAuthor } from '@calepin/shared'
import type User from '#models/user'
import Note from '#models/note'
import NoteRevision from '#models/note_revision'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import PlanService from '#services/plan_service'
import { NoteNotFoundError, NoteRevisionNotFoundError } from '#exceptions/note_errors'

/**
 * History of a note (SPEC §5, §9): listing, reading and restoring
 * revisions. A note that is missing, deleted or owned by someone else
 * answers 404, as does a revision of another note.
 */
/** Columns of a history listing: everything but the body. */
const summaryColumns = [
  'id',
  'user_id',
  'note_id',
  'revision',
  'title',
  'author',
  'author_kind',
  'created_at',
]

@inject()
export default class NoteRevisionService {
  constructor(
    private writer: EntityWriteService,
    private plans: PlanService
  ) {}

  /**
   * The latest revisions of a note, newest first, without their bodies:
   * each row carries `body_length` (in `$extras`) instead.
   */
  async list(user: User, noteId: string): Promise<NoteRevision[]> {
    await this.findLiveNote(user.id, noteId)
    return new OwnedRepository(NoteRevision, user.id)
      .query()
      .clearSelect()
      .select(summaryColumns.map((column) => `note_revisions.${column}`))
      .select(db.raw('char_length(note_revisions.body) AS body_length'))
      .where('note_revisions.note_id', noteId)
      .orderBy('note_revisions.revision', 'desc')
      .orderBy('note_revisions.created_at', 'desc')
      .limit(this.plans.maxNoteRevisions(user))
  }

  /**
   * One revision of a note, body included.
   */
  async find(user: User, noteId: string, revisionId: string): Promise<NoteRevision> {
    await this.findLiveNote(user.id, noteId)
    return this.findRevision({ ownerId: user.id, noteId, revisionId })
  }

  /**
   * Rewrites the note's title and body with those of a revision, through
   * the sync write path: new revision, new `sync_seq`, new history row.
   */
  async restore(user: User, noteId: string, revisionId: string): Promise<Note> {
    return this.writer.transaction(user.id, async (trx) => {
      const note = await this.findLiveNote(user.id, noteId, trx)
      const revision = await this.findRevision({ ownerId: user.id, noteId, revisionId, trx })
      return this.writer.update(new OwnedRepository(Note, user.id, trx), note, {
        attributes: { title: revision.title, body: revision.body, updatedAt: DateTime.now() },
        author: appRevisionAuthor,
        forceHistory: true,
        // The tasks of the restored version were checked back then, not now.
        taskChecks: [],
      })
    })
  }

  private async findRevision(input: {
    ownerId: string
    noteId: string
    revisionId: string
    trx?: TransactionClientContract
  }): Promise<NoteRevision> {
    const revision = await new OwnedRepository(NoteRevision, input.ownerId, input.trx)
      .query()
      .where('note_revisions.note_id', input.noteId)
      .where('note_revisions.id', input.revisionId)
      .first()
    if (!revision) {
      throw new NoteRevisionNotFoundError()
    }
    return revision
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
