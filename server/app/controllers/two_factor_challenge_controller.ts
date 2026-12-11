import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import TwoFactorService from '#services/two_factor_service'
import TwoFactorSession from '#services/two_factor_session'
import { twoFactorSignInValidator } from '#validators/two_factor'
import AuthUserTransformer from '#transformers/auth_user_transformer'

/**
 * Second step of the sign-in of an account with two-factor authentication
 * (SPEC §8.8), under `/api/auth/two-factor`. `POST` answers the `AuthUser`,
 * as a sign-in without it does; `DELETE` gives the sign-in up.
 */
@inject()
export default class TwoFactorChallengeController {
  constructor(
    private twoFactor: TwoFactorService,
    private pending: TwoFactorSession
  ) {}

  async store({ request, serialize }: HttpContext) {
    const input = await request.validateUsing(twoFactorSignInValidator)
    const user = await this.twoFactor.verifySignIn(
      { userId: this.pending.signInUserId(), ip: request.ip() },
      input
    )
    await this.pending.open(user)
    return serialize(AuthUserTransformer.transform(user))
  }

  /** Forgets the sign-in left waiting for its code. Nothing waiting: same answer. */
  async destroy({ response }: HttpContext) {
    this.pending.clearSignIn()
    return response.noContent()
  }
}
