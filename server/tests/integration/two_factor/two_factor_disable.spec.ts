import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import testUtils from '@adonisjs/core/services/test_utils'
import TwoFactorDisable from '#commands/two_factor_disable'
import { UserFactory } from '#database/factories/user_factory'
import { storedTotpSecret, storedTwoFactor } from '#tests/utils/two_factor'

test.group('two-factor:disable command', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('turns two-factor off for the account of the address, and for no other', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor')
      .merge({ email: 'alice@example.test', totpLastStep: 42 })
      .create()
    const other = await UserFactory.apply('withTwoFactor').create()
    const command = await ace.create(TwoFactorDisable, ['Alice@example.test'])

    await command.exec()

    command.assertSucceeded()
    command.assertLogMatches(/turned off for Alice@example\.test/)
    assert.deepEqual(await storedTwoFactor(user.id), {
      totpSecret: null,
      recoveryCodes: null,
      totpLastStep: null,
    })
    assert.isNotNull(await storedTotpSecret(other.id))
  })

  test('says so when the account has no two-factor, and succeeds', async ({ assert }) => {
    const user = await UserFactory.create()
    const command = await ace.create(TwoFactorDisable, [user.email])

    await command.exec()

    command.assertSucceeded()
    command.assertLogMatches(/not on for .*nothing to do/)
    assert.isNull(await storedTotpSecret(user.id))
  })

  test('fails with a clear message when no account has the address', async () => {
    const command = await ace.create(TwoFactorDisable, ['ghost@example.test'])

    await command.exec()

    command.assertFailed()
    command.assertLogMatches(/No account with the address ghost@example\.test/)
  })

  test('never prints the secret or a recovery code', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)
    const command = await ace.create(TwoFactorDisable, [user.email])

    await command.exec()

    const output = JSON.stringify(command.ui.logger.getLogs())
    assert.notInclude(output, before.totpSecret!)
    assert.notInclude(output, before.recoveryCodes![0]!)
  })
})
