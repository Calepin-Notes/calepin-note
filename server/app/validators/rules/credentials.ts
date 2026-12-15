import vine from '@vinejs/vine'
import { passwordRules } from '@calepin/shared'

/** An e-mail address, as registration takes it. */
export const emailField = () => vine.string().trim().email().maxLength(254)

/** A new password, with the registration rules. */
export const newPasswordField = () =>
  vine.string().minLength(passwordRules.minLength).maxLength(passwordRules.maxLength)

/** A password to check (sign-in, current password): only bounded. */
export const passwordToCheckField = () => vine.string().maxLength(passwordRules.maxLength)
