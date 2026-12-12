import { DateTime, type DurationLike } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type User from '#models/user'
import UserToken from '#models/user_token'
import { generateToken, hashToken } from '#helpers/tokens'
import type { UserTokenType } from '#constants/user_tokens'

const lifetimes: Record<UserTokenType, DurationLike> = {
  email_verification: { hours: 48 },
  password_reset: { hours: 1 },
  email_change: { hours: 24 },
}

/** An e-mail change confirmed by its link: the account and the address it moves to. */
export interface ConfirmedEmailChange {
  user: User
  newEmail: string
}

/**
 * Single-use tokens sent by e-mail. The clear value only lives in the e-mail;
 * the database keeps its SHA-256 hash.
 */
export default class UserTokenService {
  /**
   * Issues a new token and revokes the previous unused ones of the same type.
   */
  async issue(user: User, type: Exclude<UserTokenType, 'email_change'>): Promise<string> {
    return this.store(user, type, null)
  }

  /**
   * Issues the link of an e-mail change to `newEmail`: an earlier change
   * waiting for its confirmation stops working.
   */
  async issueEmailChange(user: User, newEmail: string): Promise<string> {
    return this.store(user, 'email_change', newEmail)
  }

  /**
   * Marks a valid e-mail change token as used and returns the account and
   * its new address, or null when the token is unknown, expired or used.
   */
  async consumeEmailChange(token: string): Promise<ConfirmedEmailChange | null> {
    const record = await this.take(token, 'email_change')
    if (!record?.newEmail) return null
    return { user: record.user, newEmail: record.newEmail }
  }

  /**
   * Revokes the unused links of the account (verification, reset, e-mail
   * change): sent to an address it no longer has.
   */
  async revokeAll(user: User): Promise<void> {
    await UserToken.query().where('user_id', user.id).whereNull('used_at').delete()
  }

  private async store(user: User, type: UserTokenType, newEmail: string | null): Promise<string> {
    const token = generateToken()
    await db.transaction(async (trx) => {
      await UserToken.query({ client: trx })
        .where('user_id', user.id)
        .where('type', type)
        .whereNull('used_at')
        .delete()
      await UserToken.create(
        {
          userId: user.id,
          type,
          newEmail,
          tokenHash: hashToken(token),
          expiresAt: DateTime.now().plus(lifetimes[type]),
        },
        { client: trx }
      )
    })
    return token
  }

  /**
   * Marks a valid token as used and returns its user, or null when the token
   * is unknown, expired or already used.
   */
  async consume(token: string, type: UserTokenType): Promise<User | null> {
    const record = await this.take(token, type)
    return record?.user ?? null
  }

  private take(token: string, type: UserTokenType): Promise<UserToken | null> {
    return db.transaction(async (trx) => {
      const record = await UserToken.query({ client: trx })
        .where('token_hash', hashToken(token))
        .where('type', type)
        .whereNull('used_at')
        .where('expires_at', '>', DateTime.now().toSQL())
        .preload('user')
        .forUpdate()
        .first()

      if (!record || record.user.deletedAt) {
        return null
      }

      record.usedAt = DateTime.now()
      await record.useTransaction(trx).save()
      return record
    })
  }
}
