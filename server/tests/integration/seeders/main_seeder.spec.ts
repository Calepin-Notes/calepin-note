import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import MainSeeder from '#database/seeders/main_seeder'

test.group('MainSeeder', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('the demo accounts, already filled, skip the first-launch assistant', async ({ assert }) => {
    await new MainSeeder(db.connection()).run()

    const users = await User.query().orderBy('email')
    assert.deepEqual(
      users.map((user) => user.email),
      ['alice@example.test', 'bob@example.test']
    )
    assert.isTrue(users.every((user) => user.onboardingCompletedAt !== null))
  })
})
