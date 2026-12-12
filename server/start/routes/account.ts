import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { throttleAccount, throttleAuth, throttleTwoFactorIp } from '#start/limiter'

import { controllers } from '#generated/controllers'

/**
 * The signed-in user's account, from the apps only (session cookie and
 * CSRF): time zone, color theme, language, e-mail address and password
 * (SPEC §9). Wrong current passwords and e-mail change links are also
 * counted per account by `AccountService` and `EmailChangeService`.
 */
router
  .patch('/api/account', [controllers.Account, 'update'])
  .as('account.update')
  .use([middleware.auth({ guards: ['web'] }), throttleAccount])

/**
 * Link of an e-mail change, opened from the new address: no session
 * needed, the token proves the address.
 */
router
  .post('/api/account/email/confirm', [controllers.EmailChange, 'store'])
  .as('account.email.confirm')
  .use(throttleAuth)

/**
 * Two-factor authentication of the account (SPEC §8.8), session only: an
 * MCP token never manages it. Wrong passwords and codes are also counted
 * per account by `TwoFactorService`.
 */
router
  .group(() => {
    router.post('setup', [controllers.TwoFactor, 'setup']).as('setup')
    router.post('confirm', [controllers.TwoFactor, 'confirm']).as('confirm')
    router.post('recovery-codes', [controllers.TwoFactor, 'recoveryCodes']).as('recoveryCodes')
    router.delete('/', [controllers.TwoFactor, 'destroy']).as('destroy')
  })
  .prefix('/api/account/two-factor')
  .as('account.twoFactor')
  .use([middleware.auth({ guards: ['web'] }), throttleTwoFactorIp])

/**
 * Account deletion (SPEC §9), session only. `restore` is for a visitor
 * whose sign-in was just refused with `E_ACCOUNT_PENDING_DELETION`: the
 * proof of the credentials is in their session (`AccountRestoreSession`).
 */
router
  .delete('/api/account', [controllers.AccountDeletion, 'destroy'])
  .as('account.destroy')
  .use([middleware.auth({ guards: ['web'] }), throttleTwoFactorIp])
router
  .post('/api/account/restore', [controllers.AccountDeletion, 'restore'])
  .as('account.restore')
  .use([middleware.guest(), throttleAuth])
