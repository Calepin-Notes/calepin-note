import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import LoginService from '#services/login_service'
import { loginValidator } from '#validators/auth'
import AuthUserTransformer from '#transformers/auth_user_transformer'

@inject()
export default class SessionController {
  constructor(private loginService: LoginService) {}

  async store({ request, auth, session, serialize }: HttpContext) {
    const { email, password } = await request.validateUsing(loginValidator)
    const user = await this.loginService.attempt(email, password)
    session.regenerate()
    await auth.use('web').login(user)
    return serialize(AuthUserTransformer.transform(user))
  }

  async show({ auth, serialize }: HttpContext) {
    return serialize(AuthUserTransformer.transform(auth.getUserOrFail()))
  }

  async destroy({ auth, response }: HttpContext) {
    await auth.use('web').logout()
    return response.noContent()
  }
}
