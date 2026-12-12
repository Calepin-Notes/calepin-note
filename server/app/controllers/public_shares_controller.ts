import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import PublicShareService from '#services/public_share_service'
import PublicSharedNoteTransformer from '#transformers/public_shared_note_transformer'
import { sendAttachment } from '#helpers/attachment_response'

/**
 * What a public link serves, without any account (SPEC §8.8). Params are
 * not constrained by route matchers on purpose: a malformed slug or id must
 * get the very same 404 as an unknown one, which the service answers. The
 * note body follows the shared `PublicSharedNoteResponse` contract.
 */
@inject()
export default class PublicSharesController {
  constructor(private shares: PublicShareService) {}

  async show({ params, serialize }: HttpContext) {
    const note = await this.shares.note(params.slug)
    return serialize.withoutWrapping({ note: PublicSharedNoteTransformer.transform(note) })
  }

  async attachment({ params, request, response }: HttpContext) {
    const file = await this.shares.attachment(params.slug, params.id)
    // Kept by the browser only and revalidated on every use: an image stops
    // being served as soon as the link is revoked.
    response.header('Cache-Control', 'private, no-cache')
    return sendAttachment({ request, response }, file)
  }
}
