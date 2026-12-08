import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import NoteRevisionService from '#services/note_revision_service'
import NoteRevisionTransformer from '#transformers/note_revision_transformer'
import NoteRevisionSummaryTransformer from '#transformers/note_revision_summary_transformer'
import NoteTransformer from '#transformers/note_transformer'

/**
 * History of a note (SPEC §9). Route params are UUIDs (route matchers).
 * Bodies follow the shared `NoteRevisionsResponse`, `NoteRevisionResponse`
 * and `NoteRestoreResponse` contracts, unwrapped.
 */
@inject()
export default class NoteRevisionsController {
  constructor(private revisions: NoteRevisionService) {}

  async index({ auth, params, serialize }: HttpContext) {
    const revisions = await this.revisions.list(auth.getUserOrFail(), params.id)
    return serialize.withoutWrapping({
      revisions: NoteRevisionSummaryTransformer.transform(revisions),
    })
  }

  async show({ auth, params, serialize }: HttpContext) {
    const revision = await this.revisions.find(auth.getUserOrFail(), params.id, params.revisionId)
    return serialize.withoutWrapping({ revision: NoteRevisionTransformer.transform(revision) })
  }

  async restore({ auth, params, serialize }: HttpContext) {
    const note = await this.revisions.restore(auth.getUserOrFail(), params.id, params.revisionId)
    return serialize.withoutWrapping({ note: NoteTransformer.transform(note) })
  }
}
