import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import hash from '@adonisjs/core/services/hash'
import factory from '@adonisjs/lucid/factories'
import { locales } from '@calepin/shared'
import User from '#models/user'
import TotpSecretVault from '#services/totp_secret_vault'

export const DEFAULT_TEST_PASSWORD = 'correct-horse-battery'

/** TOTP secret (Base32, 160 bits) of the accounts made with the `withTwoFactor` state. */
export const DEFAULT_TEST_TOTP_SECRET = 'KRUGS4ZANFZSAYJAORSXG5BAONSWG4TF'

/** Recovery codes, in clear, of the accounts made with the `withTwoFactor` state. */
export const DEFAULT_TEST_RECOVERY_CODES = ['K7QMX-4TPRD', 'B2CDE-FGH34', 'Z9YXW-VUT87'] as const

export const UserFactory = factory
  .define(User, ({ faker }) => ({
    email: faker.internet.email().toLowerCase(),
    password: DEFAULT_TEST_PASSWORD,
    locale: faker.helpers.arrayElement(locales),
    emailVerifiedAt: DateTime.now(),
  }))
  .state('unverified', (user) => {
    user.emailVerifiedAt = null
  })
  .state('deleted', (user) => {
    user.deletedAt = DateTime.now()
  })
  /** On the paid plan, renewed in a month. */
  .state('pro', (user) => {
    user.plan = 'pro'
    user.planExpiresAt = DateTime.now().plus({ months: 1 })
  })
  /** Created after the paid plan opened: the cap on MCP tokens applies. */
  .state('cappedTokens', (user) => {
    user.unlimitedAccessTokens = false
  })
  /**
   * Two-factor authentication on, as `TwoFactorService` leaves it: the
   * secret encrypted for this account, the recovery codes hashed.
   */
  .state('withTwoFactor', async (user) => {
    const vault = await app.container.make(TotpSecretVault)
    // The secret is bound to the id, which the model otherwise assigns on create.
    user.id ??= uuidv7()
    user.totpSecret = vault.seal(user.id, DEFAULT_TEST_TOTP_SECRET)
    user.recoveryCodes = await Promise.all(
      DEFAULT_TEST_RECOVERY_CODES.map((code) => hash.make(code))
    )
  })
  .build()
