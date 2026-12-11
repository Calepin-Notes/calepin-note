import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import env from '#start/env'
import testUtils from '@adonisjs/core/services/test_utils'
import AuthUserTransformer from '#transformers/auth_user_transformer'
import { UserFactory } from '#database/factories/user_factory'

test.group('AuthUserTransformer', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('exposes exactly the public profile', async ({ assert }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()

    const output = new AuthUserTransformer(user).toObject()

    assert.deepEqual(Object.keys(output).sort(), [
      'createdAt',
      'email',
      'emailVerified',
      'id',
      'locale',
      'onboardingCompleted',
      'plan',
      'theme',
      'themeStepSeen',
      'timeZone',
      'verificationExempt',
    ])
    assert.equal(output.locale, 'fr')
    assert.equal(output.timeZone, 'UTC')
    assert.isTrue(output.emailVerified)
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

  test('never leaks secrets', async ({ assert }) => {
    const user = await UserFactory.merge({ totpSecret: 'secret', recoveryCodes: ['x'] }).create()

    const serialized = JSON.stringify(new AuthUserTransformer(user).toObject())

    assert.notInclude(serialized, user.password)
    assert.notInclude(serialized, 'secret')
    assert.notInclude(serialized, 'recovery')
  })

  test('reports an unverified address', async ({ assert }) => {
    const user = await UserFactory.apply('unverified').create()

    assert.isFalse(new AuthUserTransformer(user).toObject().emailVerified)
  })
})
