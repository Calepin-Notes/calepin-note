import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { syncClientHeader } from '@calepin/shared'
import RealtimeService from '#services/realtime_service'
import { setupHttpGroup } from '#tests/utils/http'
import { RecordingRealtime } from '#tests/utils/realtime'
import { UserFactory } from '#database/factories/user_factory'

const tab = '0190a0a0-0000-7000-8000-000000000001'

test.group('Account: signal of a new color theme', (group) => {
  setupHttpGroup(group)

  let realtime: RecordingRealtime
  group.each.setup(() => {
    realtime = new RecordingRealtime()
    app.container.swap(RealtimeService, () => realtime)
    return () => app.container.restore(RealtimeService)
  })

  test("signals the signed-in user's channel only, with the tab as origin", async ({
    client,
    assert,
  }) => {
    await UserFactory.create()
    const user = await UserFactory.merge({ theme: 'nord' }).create()

    const response = await client
      .patch('/api/account')
      .header(syncClientHeader, tab)
      .json({ theme: 'gruvbox' })
      .loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(realtime.sent, [
      { userId: user.id, message: { type: 'account_changed', origin: tab } },
    ])
  })

  test('a refused theme and a signed-out request signal nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const refused = await client
      .patch('/api/account')
      .json({ theme: 'unknown' } as object)
      .loginAs(user)
    const signedOut = await client.patch('/api/account').json({ theme: 'nord' })

    refused.assertStatus(422)
    signedOut.assertStatus(401)
    assert.isEmpty(realtime.sent)
  })
})
