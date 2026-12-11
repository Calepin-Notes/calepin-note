import { args, BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import TwoFactorService from '#services/two_factor_service'

/**
 * Turns two-factor authentication off for one account, for a user who
 * lost both their authenticator app and their recovery codes. The
 * operator checks who is asking before running it: the account is then
 * protected by its password alone.
 */
export default class TwoFactorDisable extends BaseCommand {
  static commandName = 'two-factor:disable'
  static description = 'Turn two-factor authentication off for the account of an e-mail address'

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'E-mail address of the account' })
  declare email: string

  async run() {
    const service = await this.app.container.make(TwoFactorService)
    const outcome = await service.disableByEmail(this.email)
    if (outcome === 'unknown_account') {
      this.logger.error(`No account with the address ${this.email}`)
      this.exitCode = 1
      return
    }
    if (outcome === 'not_enabled') {
      this.logger.info(`Two-factor authentication is not on for ${this.email}: nothing to do`)
      return
    }
    this.logger.success(`Two-factor authentication turned off for ${this.email}`)
  }
}
