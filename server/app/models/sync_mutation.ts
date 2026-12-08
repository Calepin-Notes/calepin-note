import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import type { SyncMutationResult } from '@calepin/shared'
import { SyncMutationSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * Stored answer to a pushed mutation (idempotence, SPEC §6). The real key is
 * `(user_id, mutation_id)`; rows are only inserted and looked up by
 * `mutation_id` inside the owner scope, never updated, and purged after
 * the idempotence window. `fingerprint` is the mutation's
 * `mutationFingerprint`.
 */
export default class SyncMutation extends compose(SyncMutationSchema, withOwner()) {
  static selfAssignPrimaryKey = true
  static updatedAt = false

  @column({ prepare: (value: SyncMutationResult) => JSON.stringify(value) })
  declare result: SyncMutationResult
}
