import { test } from '@japa/runner'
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
      'timeZone',
    ])
    assert.equal(output.locale, 'fr')
    assert.equal(output.timeZone, 'UTC')
    assert.isTrue(output.emailVerified)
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
