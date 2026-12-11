import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import TwoFactorService from '#services/two_factor_service'
import TwoFactorSession from '#services/two_factor_session'
import { twoFactorSignInValidator } from '#validators/two_factor'
import AuthUserTransformer from '#transformers/auth_user_transformer'

/**
 * `POST /api/auth/two-factor`: second step of the sign-in of an account
 * with two-factor authentication (SPEC §8.8). Answers the `AuthUser`, as
 * a sign-in without it does.
 */
@inject()
export default class TwoFactorChallengeController {
  constructor(
    private twoFactor: TwoFactorService,
    private pending: TwoFactorSession
  ) {}

  async store({ request, serialize }: HttpContext) {
    const input = await request.validateUsing(twoFactorSignInValidator)
    const user = await this.twoFactor.verifySignIn(this.pending.signInUserId(), input)
    await this.pending.open(user)
    return serialize(AuthUserTransformer.transform(user))
  }
}
