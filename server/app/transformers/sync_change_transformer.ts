import type { SyncChange } from '@calepin/shared'
import type { SyncChangeRow } from '#types/sync'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { syncedEntities } from '#services/sync_entities'

/**
 * One change of a pull: the entity name and its record in the shared wire
 * shape of that entity.
 */
export default class SyncChangeTransformer extends BaseTransformer<SyncChangeRow> {
  toObject(): SyncChange {
    const { entity, row } = this.resource
    return { entity, data: { ...syncedEntities[entity].toWire(row) } }
  }
}
