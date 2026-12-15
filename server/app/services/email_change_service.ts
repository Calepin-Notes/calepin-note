import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import env from '#start/env'
import mail from '@adonisjs/mail/services/main'
import limiter from '@adonisjs/limiter/services/main'
import User from '#models/user'
import EmailChangeMail from '#mails/email_change_mail'
import EmailChangedNoticeMail from '#mails/email_changed_notice_mail'
import UserTokenService from '#services/user_token_service'
import { emailsLimitPer15Minutes } from '#start/limiter'
import { normalizeEmail } from '#helpers/email'
import { isUniqueViolation } from '#helpers/pg_errors'
import { appLink } from '#helpers/urls'
import { EmailTakenError, EmailUnchangedError, InvalidTokenError } from '#exceptions/auth_errors'

/**
 * Change of the account's e-mail address (SPEC §9): a link goes to the new
 * address, the account switches to it only when the link is opened, then
 * a notice goes to the previous address.
 */
@inject()
export default class EmailChangeService {
  constructor(private tokens: UserTokenService) {}

  /**
   * Checks that the account may move to `email`, before anything is
   * written: another address than its own, free (the same answer as
   * sign-up gives for a taken one), and within the e-mails an account may
   * ask for. Answers the address normalized.
   */
  async prepare(user: User, email: string): Promise<string> {
    const newEmail = normalizeEmail(email)
    if (newEmail === normalizeEmail(user.email)) {
      throw new EmailUnchangedError()
    }
    if (await this.isTaken(newEmail)) {
      throw new EmailTakenError()
    }
    await limiter
      .use({ requests: emailsLimitPer15Minutes, duration: '15 minutes' })
      .consume(`email_change:${user.id}`)
    return newEmail
  }

  /**
   * Sends the confirmation link to the new address (already prepared). An
   * earlier change still waiting for its link stops working.
   */
  async request(user: User, newEmail: string): Promise<void> {
    const token = await this.tokens.issueEmailChange(user, newEmail)
    const link = appLink(env.get('APP_URL'), '/confirm-email-change', { token })
    await mail.send(new EmailChangeMail(user, newEmail, link))
  }

  /**
   * Switches the account of the token to its new address, which the link
   * proves to be the user's (verified at once). The account's other
   * pending links are revoked and a notice goes to the previous address.
   */
  async confirm(token: string): Promise<User> {
    const change = await this.tokens.consumeEmailChange(token)
    if (!change) {
      throw new InvalidTokenError()
    }
    const { user, newEmail } = change
    const previousEmail = user.email
    await this.moveTo(user, newEmail)
    await this.tokens.revokeAll(user)
    const resetLink = appLink(env.get('APP_URL'), '/forgot-password')
    await mail.send(new EmailChangedNoticeMail(user, previousEmail, resetLink))
    return user
  }

  /** Writes the new address; taken meanwhile by another account: `EmailTakenError`. */
  private async moveTo(user: User, newEmail: string): Promise<void> {
    if (await this.isTaken(newEmail)) {
      throw new EmailTakenError()
    }
    user.email = newEmail
    user.emailVerifiedAt = DateTime.now()
    try {
      await user.save()
    } catch (error) {
      if (isUniqueViolation(error)) throw new EmailTakenError()
      throw error
    }
  }

  /** Whether any account (closed ones included, like sign-up) uses the address. */
  private async isTaken(email: string): Promise<boolean> {
    const existing = await User.query().whereRaw('lower(email) = ?', [email]).select('id').first()
    return existing !== null
  }
}
