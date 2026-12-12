import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import env from '#start/env'
import mail from '@adonisjs/mail/services/main'
import db from '@adonisjs/lucid/services/db'
import type { Locale, RegisterInput, ResetPasswordInput } from '@calepin/shared'
import User from '#models/user'
import AuthLinkMail from '#mails/auth_link_mail'
import UserTokenService from '#services/user_token_service'
import { normalizeEmail } from '#helpers/email'
import { appLink } from '#helpers/urls'
import {
  EmailTakenError,
  InvalidCredentialsError,
  InvalidTokenError,
  RegistrationClosedError,
} from '#exceptions/auth_errors'

/**
 * Account lifecycle: sign-up, e-mail verification, credentials check and
 * password reset (SPEC §9).
 */
@inject()
export default class AuthService {
  constructor(private tokens: UserTokenService) {}

  /**
   * Creates an account and sends the verification e-mail.
   */
  async register(input: RegisterInput, fallbackLocale: Locale): Promise<User> {
    if (!env.get('REGISTRATION_OPEN')) {
      throw new RegistrationClosedError()
    }
    const email = normalizeEmail(input.email)
    if (await User.findBy('email', email)) {
      throw new EmailTakenError()
    }
    const user = await User.create({
      email,
      password: input.password,
      locale: input.locale ?? fallbackLocale,
    })
    /**
     * Load database defaults (plan, storage) into the model.
     */
    await user.refresh()
    await this.sendVerificationEmail(user)
    return user
  }

  /**
   * Sends a new verification link (previous links stop working).
   */
  async sendVerificationEmail(user: User): Promise<void> {
    if (user.isEmailVerified) {
      return
    }
    const token = await this.tokens.issue(user, 'email_verification')
    const link = appLink(env.get('APP_URL'), '/verify-email', { token })
    await mail.send(new AuthLinkMail(user, 'verify', link))
  }

  /**
   * Marks the address of the token's owner as verified.
   */
  async verifyEmail(token: string): Promise<User> {
    const user = await this.tokens.consume(token, 'email_verification')
    if (!user) {
      throw new InvalidTokenError()
    }
    user.emailVerifiedAt ??= DateTime.now()
    await user.save()
    return user
  }

  /**
   * Returns the user matching the credentials, in constant time. An
   * account waiting for its purge is returned too: the right credentials
   * let its owner cancel the deletion, and opening the session refuses it
   * (`TwoFactorSession.open`).
   */
  async attempt(email: string, password: string): Promise<User> {
    try {
      return await User.verifyCredentials(normalizeEmail(email), password)
    } catch {
      throw new InvalidCredentialsError()
    }
  }

  /**
   * Sends a reset link when the account exists. Never reveals whether it does.
   */
  async forgotPassword(email: string): Promise<void> {
    const user = await User.query()
      .where('email', normalizeEmail(email))
      .whereNull('deleted_at')
      .first()
    if (!user) {
      return
    }
    const token = await this.tokens.issue(user, 'password_reset')
    const link = appLink(env.get('APP_URL'), '/reset-password', { token })
    await mail.send(new AuthLinkMail(user, 'reset', link))
  }

  /**
   * Sets a new password and signs the user out of every session.
   * A valid reset link also proves ownership of the address.
   */
  async resetPassword(input: ResetPasswordInput): Promise<User> {
    const user = await this.tokens.consume(input.token, 'password_reset')
    if (!user) {
      throw new InvalidTokenError()
    }
    user.password = input.password
    user.emailVerifiedAt ??= DateTime.now()
    await user.save()
    await db.from('sessions').where('user_id', user.id).delete()
    return user
  }
}
