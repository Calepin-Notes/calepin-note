import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import AuthService from '#services/auth_service'
import { verifyEmailValidator } from '#validators/auth'
import AuthUserTransformer from '#transformers/auth_user_transformer'

@inject()
export default class EmailVerificationController {
  constructor(private authService: AuthService) {}

  async store({ request, serialize }: HttpContext) {
    const { token } = await request.validateUsing(verifyEmailValidator)
    const user = await this.authService.verifyEmail(token)
    return serialize(AuthUserTransformer.transform(user))
  }

  async resend({ auth, response }: HttpContext) {
    await this.authService.sendVerificationEmail(auth.getUserOrFail())
    return response.noContent()
  }
}
