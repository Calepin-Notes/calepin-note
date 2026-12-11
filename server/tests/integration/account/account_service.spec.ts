import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import AccountService from '#services/account_service'
import User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'

test.group('AccountService.update', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('changes only the fields given', async ({ assert }) => {
    const user = await UserFactory.merge({ timeZone: 'Europe/Paris', theme: 'nord' }).create()

    await new AccountService().update(user, { theme: 'catppuccin' })

    const stored = await User.findOrFail(user.id)
    assert.equal(stored.theme, 'catppuccin')
    assert.equal(stored.timeZone, 'Europe/Paris')
    assert.isNull(stored.themeStepSeenAt)
    assert.isNull(stored.onboardingCompletedAt)
  })

  test('records the time zone and leaves the theme unset', async ({ assert }) => {
    const user = await UserFactory.create()

    await new AccountService().update(user, { timeZone: 'Asia/Tokyo' })

    const stored = await User.findOrFail(user.id)
    assert.equal(stored.timeZone, 'Asia/Tokyo')
    assert.isNull(stored.theme)
  })

  test('marks the theme step as seen', async ({ assert }) => {
    const user = await UserFactory.create()

    await new AccountService().update(user, { themeStepSeen: true })

    const stored = await User.findOrFail(user.id)
    assert.isNotNull(stored.themeStepSeenAt)
  })

  test('keeps the first time the theme step was seen', async ({ assert }) => {
    const seenAt = DateTime.fromISO('2026-01-02T03:04:05.000Z')
    const user = await UserFactory.merge({ themeStepSeenAt: seenAt }).create()

    await new AccountService().update(user, { themeStepSeen: true, theme: 'gruvbox' })

    const stored = await User.findOrFail(user.id)
    assert.equal(stored.themeStepSeenAt?.toMillis(), seenAt.toMillis())
    assert.equal(stored.theme, 'gruvbox')
  })

  test('marks the first-launch assistant as completed, and nothing else', async ({ assert }) => {
    const user = await UserFactory.create()

    const updated = await new AccountService().update(user, { onboardingCompleted: true })

    const stored = await User.findOrFail(user.id)
    assert.isNotNull(stored.onboardingCompletedAt)
    assert.isNotNull(updated.onboardingCompletedAt)
    assert.isNull(stored.themeStepSeenAt)
    assert.isNull(stored.theme)
  })

  test('keeps the first time the assistant was completed', async ({ assert }) => {
    const completedAt = DateTime.fromISO('2026-01-02T03:04:05.000Z')
    const user = await UserFactory.merge({ onboardingCompletedAt: completedAt }).create()

    await new AccountService().update(user, { onboardingCompleted: true })

    const stored = await User.findOrFail(user.id)
    assert.equal(stored.onboardingCompletedAt?.toMillis(), completedAt.toMillis())
  })

  test('leaves the assistant mark alone when it is not given', async ({ assert }) => {
    const user = await UserFactory.create()

    await new AccountService().update(user, { themeStepSeen: true })

    const stored = await User.findOrFail(user.id)
    assert.isNull(stored.onboardingCompletedAt)
  })

  test('changes nothing for an empty input', async ({ assert }) => {
    const user = await UserFactory.merge({ theme: 'solarized' }).create()

    await new AccountService().update(user, {})

    const stored = await User.findOrFail(user.id)
    assert.equal(stored.theme, 'solarized')
  })
})
