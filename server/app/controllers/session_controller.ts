import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { TwoFactorChallengeResponse } from '@calepin/shared'
import LoginService from '#services/login_service'
import TwoFactorSession from '#services/two_factor_session'
import UserSessions from '#services/user_sessions'
import { loginValidator } from '#validators/auth'
import AuthUserTransformer from '#transformers/auth_user_transformer'

@inject()
export default class SessionController {
  constructor(
    private loginService: LoginService,
    private twoFactorSession: TwoFactorSession,
    private sessions: UserSessions
  ) {}

  /**
   * Signs the user in, unless the account has two-factor authentication:
   * the right password then opens no session, the answer is 202
   * `TwoFactorChallengeResponse` and `POST /api/auth/two-factor` follows.
   */
  async store({ request, response, serialize }: HttpContext) {
    const { email, password } = await request.validateUsing(loginValidator)
    const user = await this.loginService.attempt(email, password)
    if (user.isTwoFactorEnabled) {
      this.twoFactorSession.startSignIn(user)
      response.status(202)
      return serialize.withoutWrapping<TwoFactorChallengeResponse>({ twoFactorRequired: true })
    }
    await this.twoFactorSession.open(user)
    return serialize(AuthUserTransformer.transform(user))
  }

  async show({ auth, serialize }: HttpContext) {
    return serialize(AuthUserTransformer.transform(auth.getUserOrFail()))
  }

  /**
   * Signs out. The session itself stays (it keeps the CSRF secret), no
   * longer tagged as the user's: closing the user's sessions later (password
   * reset) must not close this signed-out one.
   */
  async destroy({ auth, response }: HttpContext) {
    await this.sessions.untagCurrent(auth.getUserOrFail())
    await auth.use('web').logout()
    return response.noContent()
  }
}
