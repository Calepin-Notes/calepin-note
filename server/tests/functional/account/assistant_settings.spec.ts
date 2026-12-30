import { test } from '@japa/runner'
import type { AssistantAccountSettings, AuthUser } from '@calepin/shared'
import User from '#models/user'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'

const settings: AssistantAccountSettings = {
  provider: 'mistral',
  models: { mistral: 'mistral-small', anthropic: '' },
  customBaseUrl: 'https://llm.example.test/v1',
}

test.group('Account: assistant settings', (group) => {
  setupHttpGroup(group)

  test('keeps the provider, the models and the custom address, for every device of the account', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .loginAs(user)
      .json({ assistantSettings: settings })
    const me = await client.get('/api/auth/me').loginAs(user)

    response.assertStatus(200)
    assert.deepEqual((me.body() as { data: AuthUser }).data.assistantSettings as object, settings)
  })

  test('drops a key sent by mistake, wherever it is', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .patch('/api/account')
      .loginAs(user)
      .json({
        assistantKeys: { mistral: 'sk-secret' },
        assistantSettings: {
          ...settings,
          key: 'sk-secret',
          keys: { mistral: 'sk-secret' },
          models: { ...settings.models, key: 'sk-secret' },
        },
      } as object)

    response.assertStatus(200)
    const stored = await User.findOrFail(user.id)
    assert.deepEqual(stored.assistantSettings as object, settings)
    assert.notInclude(JSON.stringify(stored.$attributes), 'sk-secret')
    assert.notInclude(response.text(), 'sk-secret')
  })

  test('refuses an unknown provider or a model too long, and changes nothing', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()

    for (const invalid of [
      { provider: 'other', models: {} },
      { provider: 'openai', models: { openai: 'm'.repeat(201) } },
      { models: { openai: 42 } },
      { ...settings, customBaseUrl: 'h'.repeat(501) },
    ]) {
      const response = await client
        .patch('/api/account')
        .loginAs(user)
        .json({ assistantSettings: invalid } as object)
      response.assertStatus(422)
    }

    await user.refresh()
    assert.isNull(user.assistantSettings)
  })

  test('changes only the fields given, the models one by one', async ({ client, assert }) => {
    const user = await UserFactory.merge({ assistantSettings: settings }).create()

    await client
      .patch('/api/account')
      .loginAs(user)
      .json({ assistantSettings: { models: { groq: 'llama' } } })
    await client
      .patch('/api/account')
      .loginAs(user)
      .json({ assistantSettings: { provider: 'groq' } })

    await user.refresh()
    assert.deepEqual(user.assistantSettings as object, {
      ...settings,
      provider: 'groq',
      models: { ...settings.models, groq: 'llama' },
    })
  })

  test("leaves the other accounts' settings alone", async ({ client, assert }) => {
    const [user, other] = await UserFactory.createMany(2)

    await client.patch('/api/account').loginAs(user).json({ assistantSettings: settings })

    await other.refresh()
    assert.isNull(other.assistantSettings)
  })

  test('refuses a visitor', async ({ client }) => {
    const response = await client.patch('/api/account').json({ assistantSettings: settings })

    response.assertStatus(401)
  })
})
