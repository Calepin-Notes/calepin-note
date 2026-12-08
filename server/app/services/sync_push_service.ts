import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import { errors as vineErrors } from '@vinejs/vine'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { userRevisionAuthor, type SyncMutation, type SyncMutationResult } from '@calepin/shared'
import type { SyncedEntityDefinition, SyncedRow, ValidatedPayload } from '#types/sync'
import type User from '#models/user'
import SyncMutationRecord from '#models/sync_mutation'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import SyncIntegrityService from '#services/sync_integrity_service'
import { syncedEntities } from '#services/sync_entities'
import { decideMutation, type MutationDecision } from '#helpers/sync_decision'
import { acceptedResult, conflictResult, rejectedResult } from '#helpers/sync_results'
import {
  definedEntries,
  missingFields,
  toModelAttributes,
  unexpectedNulls,
  unknownFields,
} from '#helpers/sync_payload'

/** One mutation being applied, inside its locked transaction. */
interface MutationContext {
  trx: TransactionClientContract
  ownerId: string
  mutation: SyncMutation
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
    private integrity: SyncIntegrityService
  ) {}

  /**
   * Applies the mutations in order, each in its own transaction, and
   * returns one result per mutation. A replayed `mutation_id` gets its
   * stored result back, without any write.
   */
  async push(user: User, mutations: SyncMutation[]): Promise<SyncMutationResult[]> {
    const results: SyncMutationResult[] = []
    // Sequential on purpose: a mutation may depend on the previous ones.
    for (const mutation of mutations) {
      results.push(await this.pushOne(user.id, mutation))
    }
    return results
  }

  private pushOne(ownerId: string, mutation: SyncMutation): Promise<SyncMutationResult> {
    return this.writer.transaction(ownerId, async (trx) => {
      const records = new OwnedRepository(SyncMutationRecord, ownerId, trx)
      const known = await records.query().where('mutation_id', mutation.mutation_id).first()
      if (known) {
        return known.result
      }
      const result = await this.apply(trx, ownerId, mutation)
      await records.create({ mutationId: mutation.mutation_id, result })
      return result
    })
  }

  private async apply(
    trx: TransactionClientContract,
    ownerId: string,
    mutation: SyncMutation
  ): Promise<SyncMutationResult> {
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
      author: userRevisionAuthor,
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
      author: userRevisionAuthor,
    })
    return acceptedResult(mutation.mutation_id, row)
  }

  private async softDelete(
    context: MutationContext,
    current: SyncedRow
  ): Promise<SyncMutationResult> {
    const row = await this.writer.update(context.repository, current, {
      attributes: { deletedAt: DateTime.now() },
      author: userRevisionAuthor,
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
