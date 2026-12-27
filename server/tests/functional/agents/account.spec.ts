import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { defaultTimeZone, type AuthUser } from '@calepin/shared'
import User from '#models/user'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'

test.group('Account: time zone', (group) => {
  setupHttpGroup(group)

  test('new accounts start in UTC', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client.get('/api/auth/me').loginAs(user)

    assert.equal((response.body() as { data: AuthUser }).data.timeZone, defaultTimeZone)
  })

  test('records the time zone of the user', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ timeZone: 'Europe/Paris' })
      .loginAs(user)

    response.assertStatus(200)
    assert.equal((response.body() as { data: AuthUser }).data.timeZone, 'Europe/Paris')
    const stored = await User.findOrFail(user.id)
    assert.equal(stored.timeZone, 'Europe/Paris')
  })

  test('rejects an unknown time zone and keeps the previous one', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ timeZone: 'Mars/Olympus' })
      .loginAs(user)

    response.assertStatus(422)
    const stored = await User.findOrFail(user.id)
    assert.equal(stored.timeZone, defaultTimeZone)
  })

  test('requires a session', async ({ client }) => {
    const response = await client.patch('/api/account').json({ timeZone: 'Europe/Paris' })

    response.assertStatus(401)
  })
})

test.group('Account: color theme', (group) => {
  setupHttpGroup(group)

  test('new accounts have no theme and have not seen the theme step', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()

    const response = await client.get('/api/auth/me').loginAs(user)

    const profile = (response.body() as { data: AuthUser }).data
    assert.isNull(profile.theme)
    assert.isFalse(profile.themeStepSeen)
  })

  test('records the theme without touching the time zone', async ({ client, assert }) => {
    const user = await UserFactory.merge({ timeZone: 'Europe/Paris' }).create()

    const response = await client.patch('/api/account').json({ theme: 'solarized' }).loginAs(user)

    response.assertStatus(200)
    const profile = (response.body() as { data: AuthUser }).data
    assert.equal(profile.theme, 'solarized')
    assert.isFalse(profile.themeStepSeen)
    const stored = await User.findOrFail(user.id)
    assert.equal(stored.theme, 'solarized')
    assert.equal(stored.timeZone, 'Europe/Paris')
  })

  test('marks the theme step as seen, with or without a theme', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client.patch('/api/account').json({ themeStepSeen: true }).loginAs(user)

    response.assertStatus(200)
    const profile = (response.body() as { data: AuthUser }).data
    assert.isTrue(profile.themeStepSeen)
    assert.isNull(profile.theme)
    const stored = await User.findOrFail(user.id)
    assert.isNotNull(stored.themeStepSeenAt)
  })

  test('rejects an unknown theme and keeps the previous one', async ({ client, assert }) => {
    const user = await UserFactory.merge({ theme: 'nord' }).create()

    const response = await client
      .patch('/api/account')
      .json({ theme: 'dracula' } as object)
      .loginAs(user)

    response.assertStatus(422)
    const stored = await User.findOrFail(user.id)
    assert.equal(stored.theme, 'nord')
  })

  test('refuses to mark the theme step as not seen', async ({ client, assert }) => {
    const user = await UserFactory.merge({ themeStepSeenAt: DateTime.now() }).create()

    const response = await client
      .patch('/api/account')
      .json({ themeStepSeen: false } as object)
      .loginAs(user)

    response.assertStatus(422)
    const stored = await User.findOrFail(user.id)
    assert.isNotNull(stored.themeStepSeenAt)
  })

  test("never changes another user's theme", async ({ client, assert }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.merge({ theme: 'gruvbox' }).create()

    await client.patch('/api/account').json({ theme: 'nord' }).loginAs(user)

    const stored = await User.findOrFail(other.id)
    assert.equal(stored.theme, 'gruvbox')
  })

  test('requires a session', async ({ client }) => {
    const response = await client.patch('/api/account').json({ theme: 'nord' })

    response.assertStatus(401)
  })
})

test.group('Account: first-launch assistant', (group) => {
  setupHttpGroup(group)

  test('new accounts have not completed the assistant', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client.get('/api/auth/me').loginAs(user)

    assert.isFalse((response.body() as { data: AuthUser }).data.onboardingCompleted)
  })

  test('marks the assistant as completed without touching the rest', async ({ client, assert }) => {
    const user = await UserFactory.merge({ timeZone: 'Europe/Paris', theme: 'nord' }).create()

    const response = await client
      .patch('/api/account')
      .json({ onboardingCompleted: true })
      .loginAs(user)

    response.assertStatus(200)
    const profile = (response.body() as { data: AuthUser }).data
    assert.isTrue(profile.onboardingCompleted)
    assert.isFalse(profile.themeStepSeen)
    const stored = await User.findOrFail(user.id)
    assert.isNotNull(stored.onboardingCompletedAt)
    assert.isNull(stored.themeStepSeenAt)
    assert.equal(stored.theme, 'nord')
    assert.equal(stored.timeZone, 'Europe/Paris')
  })

  test('keeps the first completion time when the mark is sent again', async ({
    client,
    assert,
  }) => {
    const completedAt = DateTime.fromISO('2026-01-02T03:04:05.000Z')
    const user = await UserFactory.merge({ onboardingCompletedAt: completedAt }).create()

    const response = await client
      .patch('/api/account')
      .json({ onboardingCompleted: true })
      .loginAs(user)

    response.assertStatus(200)
    const stored = await User.findOrFail(user.id)
    assert.equal(stored.onboardingCompletedAt?.toMillis(), completedAt.toMillis())
  })

  test('refuses to mark the assistant as not completed', async ({ client, assert }) => {
    const user = await UserFactory.merge({ onboardingCompletedAt: DateTime.now() }).create()

    const response = await client
      .patch('/api/account')
      .json({ onboardingCompleted: false } as object)
      .loginAs(user)

    response.assertStatus(422)
    const stored = await User.findOrFail(user.id)
    assert.isNotNull(stored.onboardingCompletedAt)
  })

  test('refuses a value other than true and stores nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ onboardingCompleted: 'yes', theme: 'nord' } as object)
      .loginAs(user)

    response.assertStatus(422)
    const stored = await User.findOrFail(user.id)
    assert.isNull(stored.onboardingCompletedAt)
    assert.isNull(stored.theme)
  })

  test("never changes another user's assistant mark", async ({ client, assert }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()

    await client.patch('/api/account').json({ onboardingCompleted: true }).loginAs(user)

    const stored = await User.findOrFail(other.id)
    assert.isNull(stored.onboardingCompletedAt)
  })

  test('requires a session', async ({ client }) => {
    const response = await client.patch('/api/account').json({ onboardingCompleted: true })

    response.assertStatus(401)
  })
})

test.group('Account last version seen', (group) => {
  setupHttpGroup(group)

  test('records the version and gives it back on the profile', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .json({ lastSeenVersion: '0.4.0' })
      .loginAs(user)

    response.assertStatus(200)
    assert.equal((response.body() as { data: AuthUser }).data.lastSeenVersion, '0.4.0')
    const me = await client.get('/api/auth/me').loginAs(user)
    assert.equal((me.body() as { data: AuthUser }).data.lastSeenVersion, '0.4.0')
  })

  test('keeps the newer version when an older device answers', async ({ client, assert }) => {
    const user = await UserFactory.merge({ lastSeenVersion: '0.5.0' }).create()

    const response = await client
      .patch('/api/account')
      .json({ lastSeenVersion: '0.4.0' })
      .loginAs(user)

    response.assertStatus(200)
    assert.equal((response.body() as { data: AuthUser }).data.lastSeenVersion, '0.5.0')
  })

  test('refuses what is not a version and stores nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()

    for (const lastSeenVersion of ['v0.4.0', '0.4', 'latest', `1.0.${'9'.repeat(300)}`, 4]) {
      const response = await client
        .patch('/api/account')
        .json({ lastSeenVersion, theme: 'nord' } as object)
        .loginAs(user)
      response.assertStatus(422)
    }

    const stored = await User.findOrFail(user.id)
    assert.isNull(stored.lastSeenVersion)
    assert.isNull(stored.theme)
  })

  test("never changes another user's version", async ({ client, assert }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()

    await client.patch('/api/account').json({ lastSeenVersion: '0.4.0' }).loginAs(user)

    const stored = await User.findOrFail(other.id)
    assert.isNull(stored.lastSeenVersion)
  })

  test('requires a session', async ({ client }) => {
    const response = await client.patch('/api/account').json({ lastSeenVersion: '0.4.0' })

    response.assertStatus(401)
  })
})
