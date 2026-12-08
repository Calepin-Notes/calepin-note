import { v7 as uuidv7 } from 'uuid'
import { UserSchema } from '#database/schema'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { beforeCreate, beforeSave, column } from '@adonisjs/lucid/orm'
import { normalizeEmail } from '#helpers/email'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { type AccessToken, DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'

export default class User extends compose(UserSchema, withAuthFinder(hash)) {
  static selfAssignPrimaryKey = true

  /**
   * MCP bearer tokens (phase 7).
   */
  static accessTokens = DbAccessTokensProvider.forModel(User)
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
  }

  @beforeSave()
  static normalizeEmailOnSave(user: User) {
    if (user.$dirty.email) {
      user.email = normalizeEmail(user.email)
    }
  }

  get isEmailVerified(): boolean {
    return Boolean(this.emailVerifiedAt)
  }
}
