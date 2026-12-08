import { BaseSeeder } from '@adonisjs/lucid/seeders'
import { UserFactory } from '#database/factories/user_factory'

/**
 * Demo accounts for local development: `node ace db:seed`.
 * Two users, to check per-user isolation by hand. Password of both:
 * see DEFAULT_TEST_PASSWORD in database/factories/user_factory.ts.
 */
export default class MainSeeder extends BaseSeeder {
  static environment = ['development']

  async run() {
    await UserFactory.merge([
      { email: 'alice@example.test', locale: 'fr' },
      { email: 'bob@example.test', locale: 'en' },
    ]).createMany(2)
  }
}
