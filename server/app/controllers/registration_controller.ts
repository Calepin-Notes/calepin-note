import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { isLocale, defaultLocale } from '@calepin/shared'
import AuthService from '#services/auth_service'
import UserSessions from '#services/user_sessions'
import { registerValidator } from '#validators/auth'
import AuthUserTransformer from '#transformers/auth_user_transformer'

@inject()
export default class RegistrationController {
  constructor(
    private authService: AuthService,
    private sessions: UserSessions
  ) {}

  async store({ request, response, auth, i18n, serialize }: HttpContext) {
    const payload = await request.validateUsing(registerValidator)
    const locale = isLocale(i18n.locale) ? i18n.locale : defaultLocale
    const user = await this.authService.register(payload, locale)
    await auth.use('web').login(user)
    await this.sessions.tagCurrent(user)
    response.status(201)
    return serialize(AuthUserTransformer.transform(user))
  }
}
