import { v7 as uuidv7 } from 'uuid'
import { UserSchema } from '#database/schema'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { beforeCreate, beforeSave, column } from '@adonisjs/lucid/orm'
import { normalizeEmail } from '#helpers/email'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { type AccessToken, DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import { accessTokenPrefix, defaultTimeZone } from '@calepin/shared'

export default class User extends compose(UserSchema, withAuthFinder(hash)) {
  static selfAssignPrimaryKey = true

  /**
   * MCP bearer tokens (SPEC §10): stored hashed, shown once. Read and
   * written only through `AccessTokenService`.
   */
  static accessTokens = DbAccessTokensProvider.forModel(User, { prefix: accessTokenPrefix })
  declare currentAccessToken?: AccessToken

  /**
   * Hashed recovery codes, stored as a jsonb array.
   */
  @column({
    serializeAs: null,
    prepare: (value: string[] | null) => (value ? JSON.stringify(value) : null),
  })
  declare recoveryCodes: string[] | null

  @beforeCreate()
  static assignId(user: User) {
    user.id ??= uuidv7()
    // Same as the column defaults, but known to the model right after create.
    user.timeZone ??= defaultTimeZone
    user.mcpEnabled ??= true
    user.unlimitedAccessTokens ??= true
  }

  @beforeSave()
  static normalizeEmailOnSave(user: User) {
    if (user.$dirty.email) {
      user.email = normalizeEmail(user.email)
    }
  }

  /** Two-factor authentication is on when the account holds a TOTP secret (SPEC §8.8). */
  get isTwoFactorEnabled(): boolean {
    return Boolean(this.totpSecret)
  }

  get isEmailVerified(): boolean {
    return Boolean(this.emailVerifiedAt)
  }
}
