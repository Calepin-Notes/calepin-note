import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { appRevisionAuthor, type LoggedTaskChecks, type RevisionAuthor } from '@calepin/shared'
import type { SyncedModel, SyncedRow } from '#types/sync'
import Note from '#models/note'
import NoteRevision from '#models/note_revision'
import NoteTaskCheck from '#models/note_task_check'
import User from '#models/user'
import OwnedRepository from '#services/owned_repository'
import PlanService from '#services/plan_service'
import { hasContentChange } from '#helpers/sync_payload'
import { datedTaskChecks } from '#helpers/task_checks'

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
  /**
   * Notes written by the user: the tasks they checked, as dated by the
   * device (empty: none, as for a restore). Without it, the bodies are
   * compared and the tasks dated now.
   */
  taskChecks?: LoggedTaskChecks[]
}

/** A change of a note recorded in its history. */
interface RecordedChange {
  note: Note
  /** Body before the change; null for a new note. */
  previousBody: string | null
  input: EntityWriteInput
}

/**
 * The single write path of synced entities, shared by sync pushes, revision
 * restores and (phase 7) MCP tools (SPEC §6, §10): every accepted change
 * bumps `revision`, takes a new `sync_seq` and, for a note whose content
 * changes, adds a `note_revisions` row (the latest ones kept,
 * as many as the plan allows) and records the
 * tasks the user checked (`note_task_checks`).
 */
@inject()
export default class EntityWriteService {
  /**
   * Revisions kept per note, by owner, read once per running transaction
   * (null until a revision needs it). The advisory lock runs the
   * transactions of one owner one at a time.
   */
  private keptRevisions = new Map<string, number | null>()

  constructor(private plans: PlanService) {}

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
      this.keptRevisions.set(ownerId, null)
      try {
        return await work(trx)
      } finally {
        this.keptRevisions.delete(ownerId)
      }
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
      await this.recordTaskChecks(trx, { note: row, previousBody: null, input })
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
    const previousBody = row instanceof Note ? row.body : null
    ;(row as SyncedRow).merge({ updatedAt: DateTime.now(), ...input.attributes })
    const dirtyAttributes = Object.keys(row.$dirty)
    const recordsHistory =
      row instanceof Note &&
      (input.forceHistory || hasContentChange({ isNew: false, dirtyAttributes }))
    row.revision += 1
    row.syncSeq = await this.nextSyncSeq(trx)
    await repository.save(row)
    if (recordsHistory) {
      const note = row as SyncedRow as Note
      await this.recordRevision(trx, note, input.author)
      await this.recordTaskChecks(trx, { note, previousBody, input })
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

  /**
   * Tasks the user checked, for the activity statistics (SPEC §8.4). What
   * an MCP agent checks is never counted, neither here nor in the user's
   * next change, compared with the agent's body.
   */
  private async recordTaskChecks(
    trx: TransactionClientContract,
    { note, previousBody, input }: RecordedChange
  ) {
    if (input.author.kind !== appRevisionAuthor.kind) {
      return
    }
    const now = DateTime.now()
    const source = { logged: input.taskChecks, before: previousBody, after: note.body }
    const checks = datedTaskChecks(source, now)
    await new OwnedRepository(NoteTaskCheck, note.userId, trx).createMany(
      checks.map((check) => ({ ...check, noteId: note.id, createdAt: now }))
    )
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
    const kept = await this.maxNoteRevisions(trx, note.userId)
    // One statement: the subquery selects the ids beyond the latest ones the
    // plan keeps, nothing else.
    const stale = revisions
      .query()
      .clearSelect()
      .select('note_revisions.id')
      .where('note_revisions.note_id', note.id)
      .orderBy('note_revisions.revision', 'desc')
      .orderBy('note_revisions.created_at', 'desc')
      .offset(kept)
    await revisions.query().whereIn('note_revisions.id', stale).delete()
  }

  /** Remembered only while a `transaction()` of this instance runs, so a new plan is seen by the next one. */
  private async maxNoteRevisions(trx: TransactionClientContract, ownerId: string): Promise<number> {
    const known = this.keptRevisions.get(ownerId)
    if (typeof known === 'number') return known
    const kept = this.plans.maxNoteRevisions(await User.findOrFail(ownerId, { client: trx }))
    if (this.keptRevisions.has(ownerId)) this.keptRevisions.set(ownerId, kept)
    return kept
  }
}
