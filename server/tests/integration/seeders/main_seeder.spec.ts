import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import MainSeeder from '#database/seeders/main_seeder'

const demoEmails = ['alice@example.test', 'bob@example.test']

test.group('MainSeeder', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('the demo accounts, already filled, skip the first-launch assistant', async ({ assert }) => {
    await UserFactory.create()

    await new MainSeeder(db.connection()).run()

    // Other specs may leave accounts behind: only the demo ones are looked at.
    const users = await User.query().whereIn('email', demoEmails).orderBy('email')
    assert.deepEqual(
      users.map((user) => user.email),
      demoEmails
    )
    assert.isTrue(users.every((user) => user.onboardingCompletedAt !== null))
  })
})
