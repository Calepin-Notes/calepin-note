import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { makeAccountService } from '#tests/utils/account'
import { UserFactory } from '#database/factories/user_factory'

const tab = '0190a0a0-0000-7000-8000-000000000001'

test.group('AccountService.update: signal of a new color theme', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test("tells the user's open apps, naming the tab that asked", async ({ assert }) => {
    const user = await UserFactory.merge({ theme: 'nord' }).create()
    const { service, realtime } = makeAccountService()

    await service.update(user, { theme: 'gruvbox' }, tab)

    assert.deepEqual(realtime.sent, [
      { userId: user.id, message: { type: 'account_changed', origin: tab } },
    ])
  })

  test('sends no origin when the request names no tab', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service, realtime } = makeAccountService()

    await service.update(user, { theme: 'gruvbox' })

    assert.deepEqual(realtime.sent, [{ userId: user.id, message: { type: 'account_changed' } }])
  })

  test('says nothing when the theme stays the same or is not given', async ({ assert }) => {
    const user = await UserFactory.merge({ theme: 'nord', locale: 'en' }).create()
    const { service, realtime } = makeAccountService()

    await service.update(user, { theme: 'nord' }, tab)
    await service.update(user, { timeZone: 'Asia/Tokyo', locale: 'fr' }, tab)

    assert.isEmpty(realtime.sent)
  })
})

test.group('AccountService.update: signal of the MCP switch', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test("tells the user's open apps when it changes, and only then", async ({ assert }) => {
    const user = await UserFactory.create()
    const { service, realtime } = makeAccountService()

    await service.update(user, { mcpEnabled: true }, tab)
    await service.update(user, { mcpEnabled: false }, tab)
    await service.update(user, { mcpEnabled: false }, tab)

    assert.deepEqual(realtime.sent, [
      { userId: user.id, message: { type: 'account_changed', origin: tab } },
    ])
  })
})

test.group('AccountService.update: signal of the assistant settings', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test("tells the user's open apps when they change, and only then", async ({ assert }) => {
    const user = await UserFactory.create()
    const { service, realtime } = makeAccountService()
    const settings = { provider: 'openai' as const, models: { openai: 'gpt', mistral: 'small' } }

    await service.update(user, { assistantSettings: settings }, tab)
    const { mistral, openai } = settings.models
    await service.update(
      user,
      { assistantSettings: { provider: 'openai', models: { mistral, openai } } },
      tab
    )

    assert.deepEqual(realtime.sent, [
      { userId: user.id, message: { type: 'account_changed', origin: tab } },
    ])
  })
})
