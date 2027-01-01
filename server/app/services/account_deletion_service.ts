import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import mail from '@adonisjs/mail/services/main'
import { SessionCollection } from '@adonisjs/session'
import type { DeleteAccountInput } from '@calepin/shared'
import env from '#start/env'
import User from '#models/user'
import AccountDeletionMail from '#mails/account_deletion_mail'
import SubscriptionService from '#billing/subscription_service'
import AttachmentService from '#services/attachment_service'
import TwoFactorService from '#services/two_factor_service'
import { appLink } from '#helpers/urls'
import { purgeCutoff, purgeDateOf } from '#helpers/account_deletion'
import type { PurgeOutcome } from '#types/account_deletion'
import { AccountRestoreExpiredError } from '#exceptions/account_errors'

/**
 * Account deletion (SPEC §9 `DELETE /api/account`, §12): the account is
 * marked deleted at once (`users.deleted_at`), every way in is closed, and
 * the daily purge (`node ace accounts:purge-deleted`) erases it with all
 * its data once the grace period is over. Until then the address stays
 * taken and signing in with the right credentials offers to cancel.
 */
@inject()
export default class AccountDeletionService {
  constructor(
    private twoFactor: TwoFactorService,
    private attachments: AttachmentService,
    private sessions: SessionCollection,
    private subscriptions: SubscriptionService
  ) {}

  /**
   * Deletes the signed-in user's account once the password (and the
   * two-factor code, when it is on) is confirmed: `deleted_at` is set, the
   * MCP tokens and the e-mail links stop working, every session of the
   * account is closed, its subscription stops renewing, and a confirmation
   * e-mail gives the purge date.
   * Answers the purge date. Throws `InvalidCredentialsError` or
   * `InvalidTwoFactorCodeError`.
   */
  async request(user: User, input: DeleteAccountInput): Promise<DateTime> {
    await this.twoFactor.confirmIdentity(user, input)
    const deletedAt = await db.transaction(async (trx) => {
      const account = await User.query({ client: trx })
        .where('id', user.id)
        .forUpdate()
        .firstOrFail()
      account.deletedAt ??= DateTime.now()
      await account.save()
      await trx.from('auth_access_tokens').where('tokenable_id', account.id).delete()
      await trx.from('user_tokens').where('user_id', account.id).delete()
      return account.deletedAt
    })
    user.deletedAt = deletedAt
    await this.closeSessions(user.id)
    await this.stopRenewal(user.id)
    const purgeAt = purgeDateOf(deletedAt)
    await this.sendConfirmation(user, purgeAt)
    logger.info({ userId: user.id }, 'account deletion requested')
    return purgeAt
  }

  /**
   * Cancels the deletion of the account (the caller proved its
   * credentials): `deleted_at` is cleared. Throws
   * `AccountRestoreExpiredError` when the account was purged meanwhile. A
   * subscription stays set to end: only its owner can renew it, in the portal.
   */
  async restore(userId: string): Promise<User> {
    const user = await User.find(userId)
    if (!user) {
      throw new AccountRestoreExpiredError()
    }
    if (user.deletedAt) {
      user.deletedAt = null
      await user.save()
      logger.info({ userId: user.id }, 'account deletion cancelled')
    }
    return user
  }

  /**
   * Erases for good the accounts whose grace period is over at `now`:
   * their attachment files, then the user row, whose foreign keys cascade
   * to every row of the account. Idempotent: a purged account is gone, and
   * one that failed is tried again on the next run.
   */
  async purgeDue(now: DateTime = DateTime.now()): Promise<PurgeOutcome> {
    const cutoff = purgeCutoff(now)
    const due = await User.query()
      .select('id')
      .whereNotNull('deleted_at')
      .where('deleted_at', '<=', cutoff.toJSDate())
      .orderBy('deleted_at')
    logger.info({ due: due.length }, 'account purge started')
    const outcome: PurgeOutcome = { purged: 0, failed: 0 }
    for (const { id } of due) {
      try {
        if (await this.purgeAccount(id, cutoff)) outcome.purged += 1
      } catch (error) {
        outcome.failed += 1
        logger.error({ userId: id, err: error }, 'account purge failed')
      }
    }
    logger.info(outcome, 'account purge finished')
    return outcome
  }

  /**
   * Purges one account, under a lock of its row: an account restored
   * meanwhile is left alone. Its subscriptions end first, then its files
   * go: if either fails, the account and its rows stay for the next run.
   */
  private purgeAccount(userId: string, cutoff: DateTime): Promise<boolean> {
    return db.transaction(async (trx) => {
      const account = await User.query({ client: trx })
        .where('id', userId)
        .whereNotNull('deleted_at')
        .where('deleted_at', '<=', cutoff.toJSDate())
        .forUpdate()
        .first()
      if (!account) return false
      await this.subscriptions.endAll(userId)
      await this.attachments.deleteAllForUser(userId)
      await account.delete()
      await trx.from('sessions').where('user_id', userId).delete()
      logger.info({ userId }, 'account purged')
      return true
    })
  }

  /** Closes every session tagged with the account (stores that cannot tag hold none). */
  private async closeSessions(userId: string): Promise<void> {
    if (!this.sessions.supportsTagging()) return
    const tagged = await this.sessions.tagged(userId)
    await Promise.all(tagged.map((session) => this.sessions.destroy(session.id)))
  }

  /**
   * The deletion stands even if the payment provider does not answer: the
   * failure is logged, and the nightly check of the subscriptions tries again.
   */
  private async stopRenewal(userId: string): Promise<void> {
    try {
      await this.subscriptions.stopRenewal(userId)
    } catch (error) {
      logger.error({ userId, err: error }, 'subscription renewal could not be stopped')
    }
  }

  /**
   * The confirmation e-mail. The deletion stands even if it cannot be
   * sent: the failure is logged.
   */
  private async sendConfirmation(user: User, purgeAt: DateTime): Promise<void> {
    try {
      const signIn = appLink(env.get('APP_URL'), '/login')
      await mail.send(new AccountDeletionMail(user, purgeAt, signIn))
    } catch (error) {
      logger.error({ userId: user.id, err: error }, 'account deletion e-mail failed')
    }
  }
}
