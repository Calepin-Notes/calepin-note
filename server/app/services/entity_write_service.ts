import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { maxNoteRevisions, type RevisionAuthor } from '@calepin/shared'
import type { SyncedModel, SyncedRow } from '#types/sync'
import Note from '#models/note'
import NoteRevision from '#models/note_revision'
import OwnedRepository from '#services/owned_repository'
import { hasContentChange } from '#helpers/sync_payload'

/**
 * Advisory lock namespace of sync writes; the second key is a hash of the
 * user id. A hash collision only serializes two users' writes.
 */
export const syncLockNamespace = 4127

export interface EntityWriteInput {
  /** Model attributes (camelCase) to set. */
  attributes: Record<string, unknown>
  /** The user (apps) or an MCP token, recorded in the note history. */
  author: RevisionAuthor
  /** Record a history row even when the title and body are unchanged. */
  forceHistory?: boolean
}

/**
 * The single write path of synced entities, shared by sync pushes, revision
 * restores and (phase 7) MCP tools (SPEC §6, §10): every accepted change
 * bumps `revision`, takes a new `sync_seq` and, for a note whose content
 * changes, adds a `note_revisions` row (latest 50 kept).
 */
export default class EntityWriteService {
  /**
   * Runs `work` in a transaction holding the per-user advisory lock. The
   * writes of one user are thus committed one at a time, in `sync_seq`
   * order: a pull can never skip a change committed later with a smaller
   * `sync_seq`. Every write of this service must run inside it.
   */
  async transaction<T>(
    ownerId: string,
    work: (trx: TransactionClientContract) => Promise<T>
  ): Promise<T> {
    return db.transaction(async (trx) => {
      await trx.rawQuery('SELECT pg_advisory_xact_lock(?, hashtext(?))', [
        syncLockNamespace,
        ownerId,
      ])
      return work(trx)
    })
  }

  /**
   * Creates an entity at revision 1 for the repository's owner.
   */
  async create<M extends SyncedModel>(
    repository: OwnedRepository<M>,
    input: EntityWriteInput
  ): Promise<InstanceType<M>> {
    const trx = this.requireTransaction(repository)
    const attributes = { ...input.attributes, revision: 1, syncSeq: await this.nextSyncSeq(trx) }
    // Attributes come from a payload validated for this very model.
    const created = await repository.create(
      attributes as unknown as Parameters<OwnedRepository<M>['create']>[0]
    )
    // Re-read so that omitted fields carry their column defaults. Not a
    // RETURNING: Lucid ignores the inserted row for models with a
    // self-assigned primary key, and a raw insert would skip the model.
    const row = await repository.findOrFail(created.id)
    if (row instanceof Note) {
      await this.recordRevision(trx, row, input.author)
    }
    return row
  }

  /**
   * Applies an accepted change to a row read through the repository.
   * `updatedAt` defaults to now when the change does not carry it.
   */
  async update<M extends SyncedModel>(
    repository: OwnedRepository<M>,
    row: InstanceType<M>,
    input: EntityWriteInput
  ): Promise<InstanceType<M>> {
    const trx = this.requireTransaction(repository)
    ;(row as SyncedRow).merge({ updatedAt: DateTime.now(), ...input.attributes })
    const dirtyAttributes = Object.keys(row.$dirty)
    const recordsHistory =
      row instanceof Note &&
      (input.forceHistory || hasContentChange({ isNew: false, dirtyAttributes }))
    row.revision += 1
    row.syncSeq = await this.nextSyncSeq(trx)
    await repository.save(row)
    if (recordsHistory) {
      await this.recordRevision(trx, row as SyncedRow as Note, input.author)
    }
    return row
  }

  private requireTransaction(repository: OwnedRepository<SyncedModel>): TransactionClientContract {
    const trx = repository.transaction
    if (!trx) {
      throw new Error('Synced entities are written inside EntityWriteService.transaction()')
    }
    return trx
  }

  /**
   * Next value of the global `sync_seq` sequence. Only call it inside
   * `transaction()`: rows must commit in `sync_seq` order per user.
   */
  async nextSyncSeq(trx: TransactionClientContract): Promise<number> {
    const result = await trx.rawQuery(`SELECT nextval('sync_seq') AS seq`)
    return Number(result.rows[0].seq)
  }

  private async recordRevision(trx: TransactionClientContract, note: Note, author: RevisionAuthor) {
    const revisions = new OwnedRepository(NoteRevision, note.userId, trx)
    await revisions.create({
      noteId: note.id,
      revision: note.revision,
      title: note.title,
      body: note.body,
      author: author.name,
      authorKind: author.kind,
      createdAt: DateTime.now(),
    })
    // One statement: the subquery selects the ids beyond the latest
    // `maxNoteRevisions`, nothing else.
    const stale = revisions
      .query()
      .clearSelect()
      .select('note_revisions.id')
      .where('note_revisions.note_id', note.id)
      .orderBy('note_revisions.revision', 'desc')
      .orderBy('note_revisions.created_at', 'desc')
      .offset(maxNoteRevisions)
    await revisions.query().whereIn('note_revisions.id', stale).delete()
  }
}
