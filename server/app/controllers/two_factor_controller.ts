import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { RecoveryCodesResponse, TwoFactorSetupResponse } from '@calepin/shared'
import TwoFactorService from '#services/two_factor_service'
import TwoFactorSession from '#services/two_factor_session'
import {
  disableTwoFactorValidator,
  regenerateRecoveryCodesValidator,
  twoFactorConfirmValidator,
  twoFactorSetupValidator,
} from '#validators/two_factor'

/**
 * Two-factor authentication of the signed-in user's account (SPEC §8.8),
 * under `/api/account/two-factor`. Answers are the shared contracts,
 * unwrapped; the secret and the recovery codes are answered once.
 */
@inject()
export default class TwoFactorController {
  constructor(
    private twoFactor: TwoFactorService,
    private pending: TwoFactorSession
  ) {}

  async setup({ auth, request, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const { password } = await request.validateUsing(twoFactorSetupValidator)
    const setup = await this.twoFactor.beginSetup(user, password)
    this.pending.startSetup(user, setup.secret)
    return serialize.withoutWrapping<TwoFactorSetupResponse>(setup)
  }

  async confirm({ auth, request, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const { code } = await request.validateUsing(twoFactorConfirmValidator)
    const secret = this.pending.setupSecret(user)
    const recoveryCodes = await this.twoFactor.confirmSetup(user, secret, code)
    this.pending.clearSetup()
    return serialize.withoutWrapping<RecoveryCodesResponse>({ recoveryCodes })
  }

  async recoveryCodes({ auth, request, serialize }: HttpContext) {
    const input = await request.validateUsing(regenerateRecoveryCodesValidator)
    const recoveryCodes = await this.twoFactor.regenerateRecoveryCodes(auth.getUserOrFail(), input)
    return serialize.withoutWrapping<RecoveryCodesResponse>({ recoveryCodes })
  }

  async destroy({ auth, request, response }: HttpContext) {
    const input = await request.validateUsing(disableTwoFactorValidator)
    await this.twoFactor.disable(auth.getUserOrFail(), input)
    return response.noContent()
  }
}
