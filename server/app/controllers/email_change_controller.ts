import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import EmailChangeService from '#services/email_change_service'
import { confirmEmailChangeValidator } from '#validators/account'

/**
 * `POST /api/account/email/confirm`: the link sent to the new address of an
 * e-mail change. Public: the token alone proves the address, and the link
 * may be opened on a device without a session.
 */
@inject()
export default class EmailChangeController {
  constructor(private emailChange: EmailChangeService) {}

  async store({ request, response }: HttpContext) {
    const { token } = await request.validateUsing(confirmEmailChangeValidator)
    await this.emailChange.confirm(token)
    return response.noContent()
  }
}
