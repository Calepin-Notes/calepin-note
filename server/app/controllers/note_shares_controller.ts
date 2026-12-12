import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { syncClientHeader } from '@calepin/shared'
import NoteShareService from '#services/note_share_service'
import SharedNoteTransformer from '#transformers/shared_note_transformer'
import { syncClientOrigin } from '#helpers/realtime'

/**
 * Public link of a note, for its owner (SPEC §8.8). The note id is a UUID
 * (route matcher); the body follows the shared `SharedNoteResponse`
 * contract, unwrapped.
 */
@inject()
export default class NoteSharesController {
  constructor(private shares: NoteShareService) {}

  async store({ auth, params, request, response, serialize }: HttpContext) {
    const origin = syncClientOrigin(request.header(syncClientHeader))
    const { share, created } = await this.shares.share(auth.getUserOrFail(), params.id, origin)
    response.status(created ? 201 : 200)
    return serialize.withoutWrapping({ share: SharedNoteTransformer.transform(share) })
  }

  async destroy({ auth, params, request, response }: HttpContext) {
    const origin = syncClientOrigin(request.header(syncClientHeader))
    await this.shares.revoke(auth.getUserOrFail(), params.id, origin)
    return response.noContent()
  }
}
