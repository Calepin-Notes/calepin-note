import type Template from '#models/template'
import type { Template as TemplateWire } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { syncedBaseFields } from '#helpers/synced_wire'

/**
 * Wire shape of a note template: the shared `Template` type.
 */
export default class TemplateTransformer extends BaseTransformer<Template> {
  toObject(): TemplateWire {
    return {
      ...syncedBaseFields(this.resource),
      title: this.resource.title,
      body: this.resource.body,
      catalog_key: this.resource.catalogKey,
    }
  }
}
