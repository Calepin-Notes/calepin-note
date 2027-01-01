import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import env from '#start/env'
import testUtils from '@adonisjs/core/services/test_utils'
import AuthUserTransformer from '#transformers/auth_user_transformer'
import User from '#models/user'
import PlanService from '#services/plan_service'
import UserTokenService from '#services/user_token_service'
import { hashToken } from '#helpers/tokens'
import {
  DEFAULT_TEST_RECOVERY_CODES,
  DEFAULT_TEST_TOTP_SECRET,
  UserFactory,
} from '#database/factories/user_factory'

let plans: PlanService

const profileOf = (user: User) => new AuthUserTransformer(user).toObject(plans)

test.group('AuthUserTransformer', (group) => {
  group.setup(async () => {
    plans = await app.container.make(PlanService)
  })
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('exposes exactly the public profile', async ({ assert }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()

    const output = profileOf(user)

    assert.deepEqual(Object.keys(output).sort(), [
      'assistantSettings',
      'attachmentLimits',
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

  test('gives the image limits of the plan that applies now', async ({ assert }) => {
    const free = await UserFactory.create()
    const pro = await UserFactory.apply('pro').create()
    const ended = await UserFactory.merge({
      plan: 'pro',
      planExpiresAt: DateTime.now().minus({ minutes: 1 }),
    }).create()
    const freeLimits = { maxFileBytes: 1024 ** 2, storageQuotaBytes: 50 * 1024 ** 2 }

    assert.containSubset(profileOf(free), { plan: 'free', attachmentLimits: freeLimits })
    assert.containSubset(profileOf(ended), { plan: 'free', attachmentLimits: freeLimits })
    assert.containSubset(profileOf(pro), {
      plan: 'pro',
      attachmentLimits: { maxFileBytes: 10 * 1024 ** 2, storageQuotaBytes: 2 * 1024 ** 3 },
    })
  })

  test('gives the last version seen, null until one is recorded', async ({ assert }) => {
    const user = await UserFactory.create()
    const upToDate = await UserFactory.merge({ lastSeenVersion: '0.4.0' }).create()

    assert.isNull(profileOf(user).lastSeenVersion)
    assert.equal(profileOf(upToDate).lastSeenVersion, '0.4.0')
  })

  test('reports the MCP switch, on for a new account', async ({ assert }) => {
    const user = await UserFactory.create()
    const off = await UserFactory.merge({ mcpEnabled: false }).create()

    assert.isTrue(profileOf(user).mcpEnabled)
    assert.isFalse(profileOf(off).mcpEnabled)
  })

  test('gives the assistant settings of the account, null until they are chosen', async ({
    assert,
  }) => {
    const settings = { provider: 'mistral' as const, models: { mistral: 'mistral-small' } }
    const user = await UserFactory.create()
    const chosen = await UserFactory.merge({ assistantSettings: settings }).create()

    assert.isNull(profileOf(user).assistantSettings)
    assert.deepEqual(profileOf(chosen).assistantSettings, settings)
  })

  test('reports no theme and an unseen theme step for a new account', async ({ assert }) => {
    const user = await UserFactory.create()

    const output = profileOf(user)

    assert.isNull(output.theme)
    assert.isFalse(output.themeStepSeen)
  })

  test('reports no verification exemption by default', async ({ assert }) => {
    const user = await UserFactory.apply('unverified').create()

    assert.isFalse(profileOf(user).verificationExempt)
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

    assert.isTrue(profileOf(listed).verificationExempt)
    assert.isFalse(profileOf(listed).emailVerified)
    assert.isFalse(profileOf(other).verificationExempt)
  })

  test('reports the chosen theme and the seen theme step', async ({ assert }) => {
    const user = await UserFactory.merge({
      theme: 'nord',
      themeStepSeenAt: DateTime.now(),
    }).create()

    const output = profileOf(user)

    assert.equal(output.theme, 'nord')
    assert.isTrue(output.themeStepSeen)
  })

  test('reports an assistant that was not completed for a new account', async ({ assert }) => {
    const user = await UserFactory.create()

    assert.isFalse(profileOf(user).onboardingCompleted)
  })

  test('reports the completed assistant without touching the theme step', async ({ assert }) => {
    const user = await UserFactory.merge({ onboardingCompletedAt: DateTime.now() }).create()

    const output = profileOf(user)

    assert.isTrue(output.onboardingCompleted)
    assert.isFalse(output.themeStepSeen)
  })

  test('reports two-factor authentication off for an account without a secret', async ({
    assert,
  }) => {
    const user = await UserFactory.create()

    assert.isFalse(profileOf(user).twoFactorEnabled)
  })

  test('reports two-factor authentication on, right after create and once reloaded', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const reloaded = await User.findOrFail(user.id)

    assert.isTrue(profileOf(user).twoFactorEnabled)
    assert.isTrue(profileOf(reloaded).twoFactorEnabled)
  })

  test('never leaks the password, the TOTP secret, the recovery codes or the last step', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').merge({ totpLastStep: 60000123 }).create()
    const stored = await User.findOrFail(user.id)

    const serialized = JSON.stringify(profileOf(stored))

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

    const serialized = JSON.stringify(profileOf(stored))

    assert.include(serialized, 'current@example.test')
    assert.notInclude(serialized, 'pending@example.test')
    assert.notInclude(serialized, token)
    assert.notInclude(serialized, hashToken(token))
  })

  test('reports the language of the account', async ({ assert }) => {
    const user = await UserFactory.merge({ locale: 'en' }).create()

    assert.equal(profileOf(user).locale, 'en')
  })

  test('reports an unverified address', async ({ assert }) => {
    const user = await UserFactory.apply('unverified').create()

    assert.isFalse(profileOf(user).emailVerified)
  })
})
