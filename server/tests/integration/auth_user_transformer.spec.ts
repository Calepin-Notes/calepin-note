import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import env from '#start/env'
import testUtils from '@adonisjs/core/services/test_utils'
import AuthUserTransformer from '#transformers/auth_user_transformer'
import User from '#models/user'
import UserTokenService from '#services/user_token_service'
import { hashToken } from '#helpers/tokens'
import {
  DEFAULT_TEST_RECOVERY_CODES,
  DEFAULT_TEST_TOTP_SECRET,
  UserFactory,
} from '#database/factories/user_factory'

test.group('AuthUserTransformer', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('exposes exactly the public profile', async ({ assert }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()

    const output = new AuthUserTransformer(user).toObject()

    assert.deepEqual(Object.keys(output).sort(), [
      'assistantSettings',
      'createdAt',
      'email',
      'emailVerified',
      'id',
      'lastSeenVersion',
      'locale',
      'mcpEnabled',
      'onboardingCompleted',
      'plan',
      'theme',
      'themeStepSeen',
      'timeZone',
      'twoFactorEnabled',
      'verificationExempt',
    ])
    assert.equal(output.locale, 'fr')
    assert.equal(output.timeZone, 'UTC')
    assert.isTrue(output.emailVerified)
  })

  test('gives the last version seen, null until one is recorded', async ({ assert }) => {
    const user = await UserFactory.create()
    const upToDate = await UserFactory.merge({ lastSeenVersion: '0.4.0' }).create()

    assert.isNull(new AuthUserTransformer(user).toObject().lastSeenVersion)
    assert.equal(new AuthUserTransformer(upToDate).toObject().lastSeenVersion, '0.4.0')
  })

  test('reports the MCP switch, on for a new account', async ({ assert }) => {
    const user = await UserFactory.create()
    const off = await UserFactory.merge({ mcpEnabled: false }).create()

    assert.isTrue(new AuthUserTransformer(user).toObject().mcpEnabled)
    assert.isFalse(new AuthUserTransformer(off).toObject().mcpEnabled)
  })

  test('gives the assistant settings of the account, null until they are chosen', async ({
    assert,
  }) => {
    const settings = { provider: 'mistral' as const, models: { mistral: 'mistral-small' } }
    const user = await UserFactory.create()
    const chosen = await UserFactory.merge({ assistantSettings: settings }).create()

    assert.isNull(new AuthUserTransformer(user).toObject().assistantSettings)
    assert.deepEqual(new AuthUserTransformer(chosen).toObject().assistantSettings, settings)
  })

  test('reports no theme and an unseen theme step for a new account', async ({ assert }) => {
    const user = await UserFactory.create()

    const output = new AuthUserTransformer(user).toObject()

    assert.isNull(output.theme)
    assert.isFalse(output.themeStepSeen)
  })

  test('reports no verification exemption by default', async ({ assert }) => {
    const user = await UserFactory.apply('unverified').create()

    assert.isFalse(new AuthUserTransformer(user).toObject().verificationExempt)
  })

  test('reports the exemption of an address listed by the operator, and of no other', async ({
    assert,
    cleanup,
  }) => {
    const listed = await UserFactory.apply('unverified')
      .merge({ email: 'owner@example.test' })
      .create()
    const other = await UserFactory.apply('unverified').create()
    env.set('EMAIL_VERIFICATION_EXEMPT', 'someone@example.test, Owner@Example.test')
    cleanup(() => env.set('EMAIL_VERIFICATION_EXEMPT', undefined))

    assert.isTrue(new AuthUserTransformer(listed).toObject().verificationExempt)
    assert.isFalse(new AuthUserTransformer(listed).toObject().emailVerified)
    assert.isFalse(new AuthUserTransformer(other).toObject().verificationExempt)
  })

  test('reports the chosen theme and the seen theme step', async ({ assert }) => {
    const user = await UserFactory.merge({
      theme: 'nord',
      themeStepSeenAt: DateTime.now(),
    }).create()

    const output = new AuthUserTransformer(user).toObject()

    assert.equal(output.theme, 'nord')
    assert.isTrue(output.themeStepSeen)
  })

  test('reports an assistant that was not completed for a new account', async ({ assert }) => {
    const user = await UserFactory.create()

    assert.isFalse(new AuthUserTransformer(user).toObject().onboardingCompleted)
  })

  test('reports the completed assistant without touching the theme step', async ({ assert }) => {
    const user = await UserFactory.merge({ onboardingCompletedAt: DateTime.now() }).create()

    const output = new AuthUserTransformer(user).toObject()

    assert.isTrue(output.onboardingCompleted)
    assert.isFalse(output.themeStepSeen)
  })

  test('reports two-factor authentication off for an account without a secret', async ({
    assert,
  }) => {
    const user = await UserFactory.create()

    assert.isFalse(new AuthUserTransformer(user).toObject().twoFactorEnabled)
  })

  test('reports two-factor authentication on, right after create and once reloaded', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const reloaded = await User.findOrFail(user.id)

    assert.isTrue(new AuthUserTransformer(user).toObject().twoFactorEnabled)
    assert.isTrue(new AuthUserTransformer(reloaded).toObject().twoFactorEnabled)
  })

  test('never leaks the password, the TOTP secret, the recovery codes or the last step', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').merge({ totpLastStep: 60000123 }).create()
    const stored = await User.findOrFail(user.id)

    const serialized = JSON.stringify(new AuthUserTransformer(stored).toObject())

    assert.notInclude(serialized, stored.password)
    assert.notInclude(serialized, stored.totpSecret!)
    assert.notInclude(serialized, DEFAULT_TEST_TOTP_SECRET)
    for (const hashed of stored.recoveryCodes!) {
      assert.notInclude(serialized, hashed)
    }
    for (const code of DEFAULT_TEST_RECOVERY_CODES) {
      assert.notInclude(serialized, code)
    }
    assert.notInclude(serialized, '60000123')
    assert.notMatch(serialized, /secret|recovery|totp|lastStep|password/i)
  })

  test('the model itself serializes none of its secrets', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').merge({ totpLastStep: 60000123 }).create()
    const stored = await User.findOrFail(user.id)

    const serialized = stored.serialize()

    assert.notProperty(serialized, 'password')
    assert.notProperty(serialized, 'totpSecret')
    assert.notProperty(serialized, 'recoveryCodes')
    assert.notProperty(serialized, 'totpLastStep')
    assert.notInclude(JSON.stringify(serialized), stored.totpSecret!)
    assert.notInclude(JSON.stringify(serialized), '60000123')
  })

  test('never leaks a pending e-mail change: neither the new address nor its token', async ({
    assert,
  }) => {
    const user = await UserFactory.merge({ email: 'current@example.test' }).create()
    const token = await new UserTokenService().issueEmailChange(user, 'pending@example.test')
    const stored = await User.findOrFail(user.id)

    const serialized = JSON.stringify(new AuthUserTransformer(stored).toObject())

    assert.include(serialized, 'current@example.test')
    assert.notInclude(serialized, 'pending@example.test')
    assert.notInclude(serialized, token)
    assert.notInclude(serialized, hashToken(token))
  })

  test('reports the language of the account', async ({ assert }) => {
    const user = await UserFactory.merge({ locale: 'en' }).create()

    assert.equal(new AuthUserTransformer(user).toObject().locale, 'en')
  })

  test('reports an unverified address', async ({ assert }) => {
    const user = await UserFactory.apply('unverified').create()

    assert.isFalse(new AuthUserTransformer(user).toObject().emailVerified)
  })
})
