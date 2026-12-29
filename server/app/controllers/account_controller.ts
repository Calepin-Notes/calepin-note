import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { syncClientHeader } from '@calepin/shared'
import AccountService from '#services/account_service'
import { updateAccountValidator } from '#validators/account'
import { syncClientOrigin } from '#helpers/realtime'
import AuthUserTransformer from '#transformers/auth_user_transformer'

/**
 * `PATCH /api/account` (SPEC §9). Answers the updated `AuthUser`.
 */
@inject()
export default class AccountController {
  constructor(private account: AccountService) {}

  async update({ auth, request, serialize }: HttpContext) {
    const input = await request.validateUsing(updateAccountValidator)
    const origin = syncClientOrigin(request.header(syncClientHeader))
    const user = await this.account.update(auth.getUserOrFail(), input, origin)
    return serialize(AuthUserTransformer.transform(user))
  }
}
