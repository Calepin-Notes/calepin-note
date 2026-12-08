import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import AuthService from '#services/auth_service'
import { forgotPasswordValidator, resetPasswordValidator } from '#validators/auth'

@inject()
export default class PasswordResetController {
  constructor(private authService: AuthService) {}

  /**
   * Always answers 204, whether the account exists or not.
   */
  async forgot({ request, response }: HttpContext) {
    const { email } = await request.validateUsing(forgotPasswordValidator)
    await this.authService.forgotPassword(email)
    return response.noContent()
  }

  async reset({ request, response }: HttpContext) {
    const payload = await request.validateUsing(resetPasswordValidator)
    await this.authService.resetPassword(payload)
    return response.noContent()
  }
}
