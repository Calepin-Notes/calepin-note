import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import AccessTokenService from '#services/access_token_service'
import { createAccessTokenValidator } from '#validators/access_tokens'
import AccessTokenTransformer from '#transformers/access_token_transformer'

/**
 * MCP tokens of the signed-in user (SPEC §9): `AccessTokensResponse`,
 * `CreatedAccessTokenResponse` (the secret, once) and 204 on revocation.
 * The `id` param is numeric (route matcher).
 */
@inject()
export default class AccessTokensController {
  constructor(private tokens: AccessTokenService) {}

  async index({ auth, serialize }: HttpContext) {
    const tokens = await this.tokens.list(auth.getUserOrFail())
    return serialize.withoutWrapping({ tokens: AccessTokenTransformer.transform(tokens) })
  }

  async store({ auth, request, response, serialize }: HttpContext) {
    const input = await request.validateUsing(createAccessTokenValidator)
    const created = await this.tokens.create(auth.getUserOrFail(), input)
    response.status(201)
    return serialize.withoutWrapping({
      token: AccessTokenTransformer.transform(created.token),
      secret: created.secret,
    })
  }

  async destroy({ auth, params, response }: HttpContext) {
    await this.tokens.revoke(auth.getUserOrFail(), Number(params.id))
    return response.noContent()
  }
}
