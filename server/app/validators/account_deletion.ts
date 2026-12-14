import vine from '@vinejs/vine'
import { password, recoveryCode, totpCode } from '#validators/two_factor'
import { notWith } from '#validators/rules/not_with'

/**
 * `DELETE /api/account`: the current password, and at most one code (TOTP
 * or recovery). Whether a code is needed depends on the account, so the
 * service decides: a missing code on an account with two-factor
 * authentication is a wrong code.
 */
export const deleteAccountValidator = vine.create({
  password: password(),
  code: totpCode().optional(),
  recoveryCode: recoveryCode().use(notWith('code')).optional(),
})
