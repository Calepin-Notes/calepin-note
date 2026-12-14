import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { AccountDeletionResponse } from '@calepin/shared'
import AccountDeletionService from '#services/account_deletion_service'
import AccountRestoreSession from '#services/account_restore_session'
import TwoFactorSession from '#services/two_factor_session'
import { deleteAccountValidator } from '#validators/account_deletion'
import AuthUserTransformer from '#transformers/auth_user_transformer'

/**
 * Account deletion (SPEC §9): `DELETE /api/account` deletes the signed-in
 * user's account and signs out; `POST /api/account/restore` cancels the
 * deletion after a sign-in refused with `E_ACCOUNT_PENDING_DELETION`, and
 * signs in.
 */
@inject()
export default class AccountDeletionController {
  constructor(
    private deletion: AccountDeletionService,
    private restoreSession: AccountRestoreSession,
    private signIn: TwoFactorSession
  ) {}

  async destroy({ auth, request, serialize }: HttpContext) {
    const input = await request.validateUsing(deleteAccountValidator)
    const purgeAt = await this.deletion.request(auth.getUserOrFail(), input)
    await auth.use('web').logout()
    return serialize.withoutWrapping<AccountDeletionResponse>({ purgeAt: purgeAt.toUTC().toISO()! })
  }

  async restore({ serialize }: HttpContext) {
    const user = await this.deletion.restore(this.restoreSession.userId())
    await this.signIn.open(user)
    return serialize(AuthUserTransformer.transform(user))
  }
}
