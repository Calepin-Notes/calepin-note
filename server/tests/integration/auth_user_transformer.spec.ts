import { test } from '@japa/runner'
import { DateTime } from 'luxon'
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
      'plan',
      'theme',
      'themeStepSeen',
      'timeZone',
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

  test('reports the chosen theme and the seen theme step', async ({ assert }) => {
    const user = await UserFactory.merge({
      theme: 'nord',
      themeStepSeenAt: DateTime.now(),
    }).create()

    const output = new AuthUserTransformer(user).toObject()

    assert.equal(output.theme, 'nord')
    assert.isTrue(output.themeStepSeen)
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
