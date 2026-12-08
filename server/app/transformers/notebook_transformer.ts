import type Notebook from '#models/notebook'
import type { Notebook as NotebookWire } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { syncedBaseFields } from '#helpers/synced_wire'

/**
 * Wire shape of a notebook: the shared `Notebook` type.
 */
export default class NotebookTransformer extends BaseTransformer<Notebook> {
  toObject(): NotebookWire {
    return {
      ...syncedBaseFields(this.resource),
      name: this.resource.name,
      parent_id: this.resource.parentId,
      position: this.resource.position,
      icon: this.resource.icon,
      is_default: this.resource.isDefault,
    }
  }
}
