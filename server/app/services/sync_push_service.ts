import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { DateTime } from 'luxon'
import { errors as vineErrors } from '@vinejs/vine'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { appRevisionAuthor, type SyncMutation, type SyncMutationResult } from '@calepin/shared'
import type { SyncedEntityDefinition, SyncedRow, ValidatedPayload } from '#types/sync'
import type User from '#models/user'
import Note from '#models/note'
import AttachmentService from '#services/attachment_service'
import SyncMutationRecord from '#models/sync_mutation'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import RealtimeService from '#services/realtime_service'
import SyncIntegrityService from '#services/sync_integrity_service'
import { syncedEntities } from '#services/sync_entities'
import { decideMutation, type MutationDecision } from '#helpers/sync_decision'
import {
  acceptedResult,
  conflictResult,
  needsServerVersion,
  rejectedResult,
} from '#helpers/sync_results'
import { parseLoggedTaskChecks } from '#helpers/task_checks'
import { mutationFingerprint } from '#helpers/sync_fingerprint'
import { isPostgresDataError } from '#helpers/pg_errors'
import {
  definedEntries,
  missingFields,
  toModelAttributes,
  unexpectedNulls,
  unknownFields,
} from '#helpers/sync_payload'

/** One mutation inside its locked transaction (or savepoint). */
interface MutationScope {
  trx: TransactionClientContract
  ownerId: string
  mutation: SyncMutation
}

/** One mutation being applied, with its entity and current row. */
interface MutationContext extends MutationScope {
  definition: SyncedEntityDefinition
  repository: OwnedRepository<SyncedEntityDefinition['model']>
  current: SyncedRow | null
}

/**
 * Push side of the sync protocol (SPEC §6, docs/sync-protocol.md). The
 * server never merges: each mutation is accepted, answered with a conflict
 * or rejected.
 */
@inject()
export default class SyncPushService {
  constructor(
    private writer: EntityWriteService,
    private integrity: SyncIntegrityService,
    private realtime: RealtimeService,
    private attachments: AttachmentService
  ) {}

  /**
   * Applies the mutations in order, each in its own transaction, and
   * returns one result per mutation. A replayed `mutation_id` gets its
   * stored result back, without any write, when it carries the same
   * mutation (same fingerprint); a different mutation under a known
   * `mutation_id` is rejected as `invalid`, the stored row left untouched.
   * A mutation the database refuses (data or constraint error) is
   * rejected as `invalid` instead of failing the whole push.
   *
   * When something was written, the user's other open apps are told to
   * pull at once (SSE) instead of waiting for their next periodic pull;
   * `origin`, the sending tab, comes back in the signal so that it can
   * ignore it.
   */
  async push(
    user: User,
    mutations: SyncMutation[],
    origin?: string
  ): Promise<SyncMutationResult[]> {
    const results: SyncMutationResult[] = []
    // Sequential on purpose: a mutation may depend on the previous ones.
    for (const mutation of mutations) {
      results.push(await this.pushOne(user.id, mutation))
    }
    if (results.some((result) => result.status === 'accepted')) {
      this.realtime.notify(user.id, origin ? { type: 'changed', origin } : { type: 'changed' })
    }
    return results
  }

  private pushOne(ownerId: string, mutation: SyncMutation): Promise<SyncMutationResult> {
    const fingerprint = mutationFingerprint(mutation)
    return this.writer.transaction(ownerId, async (trx) => {
      const scope: MutationScope = { trx, ownerId, mutation }
      const records = new OwnedRepository(SyncMutationRecord, ownerId, trx)
      const known = await records
        .query()
        .where('sync_mutations.mutation_id', mutation.mutation_id)
        .first()
      if (known) {
        return known.fingerprint === fingerprint
          ? known.result
          : this.withServerVersion(scope, rejectedResult(mutation.mutation_id, 'invalid'))
      }
      const before = await this.noteDeletedAt(scope)
      const applied = await this.applyInSavepoint(scope)
      await this.syncNoteAttachments(scope, applied, before)
      const result = await this.withServerVersion(scope, applied)
      await records.create({ mutationId: mutation.mutation_id, fingerprint, result })
      return result
    })
  }

  /** The deletion date of the note a `notes` mutation targets, before it is applied. */
  private async noteDeletedAt({ trx, ownerId, mutation }: MutationScope): Promise<DateTime | null> {
    if (mutation.entity !== 'notes') {
      return null
    }
    const note = await new OwnedRepository(Note, ownerId, trx).find(mutation.id)
    return note?.deletedAt ?? null
  }

  /**
   * Attachments follow their note: one deleted by an accepted mutation takes
   * them with it (rows tombstoned, files kept), and one brought back (a
   * modification wins over a delete) restores the rows tombstoned with it.
   */
  private async syncNoteAttachments(
    { trx, ownerId, mutation }: MutationScope,
    result: SyncMutationResult,
    deletedBefore: DateTime | null
  ): Promise<void> {
    if (mutation.entity !== 'notes' || result.status !== 'accepted') {
      return
    }
    const note = await new OwnedRepository(Note, ownerId, trx).find(mutation.id)
    if (note?.deletedAt) {
      await this.attachments.softDeleteForNote(trx, ownerId, note.id, note.deletedAt)
    } else if (note && deletedBefore) {
      await this.attachments.restoreForNote(trx, ownerId, note.id, deletedBefore)
    }
  }

  /**
   * Applies the mutation inside a savepoint: when PostgreSQL refuses the
   * values (SQLSTATE class 22 or 23), its writes are rolled back and the
   * mutation is rejected as `invalid`, so that it does not block the
   * client's queue with a 500 forever. Other errors still fail the push.
   */
  private async applyInSavepoint({
    trx,
    ownerId,
    mutation,
  }: MutationScope): Promise<SyncMutationResult> {
    try {
      return await trx.transaction((savepoint) => this.apply({ trx: savepoint, ownerId, mutation }))
    } catch (error) {
      if (!isPostgresDataError(error)) {
        throw error
      }
      // Never the values: they may hold note contents.
      logger.warn(
        { entity: mutation.entity, sqlState: (error as { code: string }).code },
        'sync mutation refused by the database'
      )
      return rejectedResult(mutation.mutation_id, 'invalid')
    }
  }

  /**
   * Adds the current server version to an `invalid` rejection when the
   * user already has the entity: the client writes it back instead of
   * keeping a local version the server will never accept.
   */
  private async withServerVersion(
    { trx, ownerId, mutation }: MutationScope,
    result: SyncMutationResult
  ): Promise<SyncMutationResult> {
    if (result.status !== 'rejected' || !needsServerVersion(result)) {
      return result
    }
    const definition = syncedEntities[mutation.entity]
    const current = await new OwnedRepository(definition.model, ownerId, trx).find(mutation.id)
    return current
      ? rejectedResult(mutation.mutation_id, result.reason, { ...definition.toWire(current) })
      : result
  }

  private async apply({ trx, ownerId, mutation }: MutationScope): Promise<SyncMutationResult> {
    const definition = syncedEntities[mutation.entity]
    const repository = new OwnedRepository(definition.model, ownerId, trx)
    const current = await repository.find(mutation.id)
    const context: MutationContext = { trx, ownerId, mutation, definition, repository, current }
    const decision = decideMutation({
      current,
      baseRevision: mutation.base_revision,
      idTaken: current !== null || (await repository.idTaken(mutation.id)),
    })
    const handlers: Record<MutationDecision, () => Promise<SyncMutationResult>> = {
      not_found: async () => rejectedResult(mutation.mutation_id, 'not_found'),
      conflict: async () =>
        conflictResult(mutation.mutation_id, { ...definition.toWire(current!) }),
      create: () => this.create(context),
      apply: () =>
        mutation.op === 'delete'
          ? this.softDelete(context, current!)
          : this.update(context, current!),
    }
    return handlers[decision]()
  }

  /**
   * New entity. A delete of an entity the server never saw stores its
   * tombstone, so that every device learns about it.
   */
  private async create(context: MutationContext): Promise<SyncMutationResult> {
    const { mutation, definition } = context
    const payload = await this.readPayload(definition, mutation.data, true)
    if (!payload) {
      return rejectedResult(mutation.mutation_id, 'invalid')
    }
    const deletedAt = this.deletedAtOf(mutation, payload)
    const problem = await this.checkIntegrity(context, payload, deletedAt === null)
    if (problem) {
      return problem
    }
    const row = await this.writer.create(context.repository, {
      attributes: { ...toModelAttributes(payload), id: mutation.id, deletedAt },
      author: appRevisionAuthor,
      taskChecks: parseLoggedTaskChecks(mutation.task_checks),
    })
    return acceptedResult(mutation.mutation_id, row)
  }

  /**
   * Change on the current revision. An upsert without `deleted_at` (or with
   * null) makes the entity live again: a resent local version restores an
   * entity deleted elsewhere. `created_at` never changes.
   */
  private async update(context: MutationContext, current: SyncedRow): Promise<SyncMutationResult> {
    const { mutation, definition } = context
    const payload = await this.readPayload(definition, mutation.data, false)
    if (!payload) {
      return rejectedResult(mutation.mutation_id, 'invalid')
    }
    const deletedAt = this.deletedAtOf(mutation, payload)
    const values = { ...definition.toWire(current), ...payload }
    const problem = await this.checkIntegrity(context, values, deletedAt === null)
    if (problem) {
      return problem
    }
    const attributes = toModelAttributes(payload)
    delete attributes.createdAt
    const row = await this.writer.update(context.repository, current, {
      attributes: { ...attributes, deletedAt },
      author: appRevisionAuthor,
      taskChecks: parseLoggedTaskChecks(mutation.task_checks),
    })
    return acceptedResult(mutation.mutation_id, row)
  }

  private async softDelete(
    context: MutationContext,
    current: SyncedRow
  ): Promise<SyncMutationResult> {
    const row = await this.writer.update(context.repository, current, {
      attributes: { deletedAt: DateTime.now() },
      author: appRevisionAuthor,
    })
    return acceptedResult(context.mutation.mutation_id, row)
  }

  /**
   * Deletion date to store: now for `op: delete`; for an upsert, the
   * payload's `deleted_at`, null (live) when absent.
   */
  private deletedAtOf(mutation: SyncMutation, payload: ValidatedPayload): DateTime | null {
    if (mutation.op === 'delete') {
      return DateTime.now()
    }
    return (payload.deleted_at as DateTime | null | undefined) ?? null
  }

  private async checkIntegrity(
    context: MutationContext,
    values: Record<string, unknown>,
    live: boolean
  ): Promise<SyncMutationResult | null> {
    const { trx, ownerId, mutation } = context
    const problem = await this.integrity.check({
      trx,
      ownerId,
      entity: mutation.entity,
      id: mutation.id,
      values,
      live,
    })
    if (!problem) {
      return null
    }
    return problem.reason === 'duplicate'
      ? rejectedResult(mutation.mutation_id, 'duplicate', {
          ...syncedEntities[mutation.entity].toWire(problem.existing),
        })
      : rejectedResult(mutation.mutation_id, 'invalid')
  }

  /**
   * Validated payload, or null when it holds unknown keys, misses a field
   * required to create the entity, or fails the entity validator.
   */
  private async readPayload(
    definition: SyncedEntityDefinition,
    data: Record<string, unknown>,
    creating: boolean
  ): Promise<ValidatedPayload | null> {
    const problems = [
      ...unknownFields(data, definition.fields),
      ...unexpectedNulls(data, definition),
      ...(creating ? missingFields(data, definition.requiredOnCreate) : []),
    ]
    if (problems.length > 0) {
      return null
    }
    try {
      return definedEntries(await definition.validate(data))
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        return null
      }
      throw error
    }
  }
}
