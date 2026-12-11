import encryption from '@adonisjs/core/services/encryption'
import { totpSecretPurpose } from '#helpers/two_factor'

/**
 * TOTP secrets at rest (SPEC §5 `users.totp_secret`): encrypted with the
 * application key and bound to their account, so that a value copied to
 * another row does not open there.
 */
export default class TotpSecretVault {
  /** The value to store in `users.totp_secret` (or in the session during enrolment). */
  seal(userId: string, secret: string): string {
    return encryption.encrypt(secret, undefined, totpSecretPurpose(userId))
  }

  /** The secret back, or null when the value was altered or belongs to another account. */
  open(userId: string, sealed: string): string | null {
    const secret = encryption.decrypt<unknown>(sealed, totpSecretPurpose(userId))
    return typeof secret === 'string' ? secret : null
  }
}
