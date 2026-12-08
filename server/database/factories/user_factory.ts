import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import { locales } from '@calepin/shared'
import User from '#models/user'

export const DEFAULT_TEST_PASSWORD = 'correct-horse-battery'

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
  .build()
