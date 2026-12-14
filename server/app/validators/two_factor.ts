import vine from '@vinejs/vine'
import {
  normalizeRecoveryCode,
  normalizeTotpCode,
  passwordRules,
  recoveryCodePattern,
  totpCodePattern,
} from '@calepin/shared'
import { notWith } from '#validators/rules/not_with'

/** A TOTP code; spaces typed between the digits are dropped. */
export const totpCode = () =>
  vine
    .string()
    .parse((value) => (typeof value === 'string' ? normalizeTotpCode(value) : value))
    .regex(totpCodePattern)

/** A recovery code, brought to its canonical form (upper case, one dash). */
export const recoveryCode = () =>
  vine
    .string()
    .parse((value) => (typeof value === 'string' ? normalizeRecoveryCode(value) : value))
    .regex(recoveryCodePattern)

/** The current password, taken verbatim as at login. */
export const password = () => vine.string().maxLength(passwordRules.maxLength)

/** A TOTP code or a recovery code: exactly one of them. */
const oneCode = () => ({
  code: totpCode().optional().requiredIfMissing('recoveryCode'),
  recoveryCode: recoveryCode().use(notWith('code')).optional(),
})

/** `POST /api/auth/two-factor`. */
export const twoFactorSignInValidator = vine.create({ ...oneCode() })

/** `POST /api/account/two-factor/setup`. */
export const twoFactorSetupValidator = vine.create({ password: password() })

/** `POST /api/account/two-factor/confirm`. */
export const twoFactorConfirmValidator = vine.create({ code: totpCode() })

/** `POST /api/account/two-factor/recovery-codes`. */
export const regenerateRecoveryCodesValidator = vine.create({
  password: password(),
  ...oneCode(),
})

/** `DELETE /api/account/two-factor`. */
export const disableTwoFactorValidator = vine.create({ password: password(), ...oneCode() })
