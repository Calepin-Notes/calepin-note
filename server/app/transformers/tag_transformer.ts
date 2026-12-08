import type Tag from '#models/tag'
import type { Tag as TagWire } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { syncedBaseFields } from '#helpers/synced_wire'

/**
 * Wire shape of a tag: the shared `Tag` type.
 */
export default class TagTransformer extends BaseTransformer<Tag> {
  toObject(): TagWire {
    return {
      ...syncedBaseFields(this.resource),
      name: this.resource.name,
      color: this.resource.color,
    }
  }
}
