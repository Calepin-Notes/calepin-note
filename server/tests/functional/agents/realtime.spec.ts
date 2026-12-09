import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import { expectedUserHeader, syncClientHeader, userChannel } from '@calepin/shared'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { captureBroadcasts } from '#tests/utils/agents'
import { mutation, notebookPayload, pushAs } from '#tests/utils/sync'

test.group('Realtime channel', (group) => {
  setupHttpGroup(group)

  test('refuses a signed-out subscription', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/__transmit/subscribe')
      .json({ uid: uuidv7(), channel: userChannel(user.id) })

    response.assertStatus(401)
  })

  test('refuses to open a stream when signed out', async ({ client }) => {
    const response = await client.get('/__transmit/events').qs({ uid: uuidv7() })

    response.assertStatus(401)
  })

  test('lets a user subscribe their stream to their own channel only', async ({ client }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const uid = uuidv7()
    // The stream stays open: the request is cut short once the test is done.
    const stream = client
      .get('/__transmit/events')
      .qs({ uid })
      .loginAs(bob!)
      .timeout(500)
      .then(
        () => undefined,
        () => undefined
      )
    await new Promise((resolve) => setTimeout(resolve, 100))

    const own = await client
      .post('/__transmit/subscribe')
      .json({ uid, channel: userChannel(bob!.id) })
      .loginAs(bob!)
    const foreign = await client
      .post('/__transmit/subscribe')
      .json({ uid, channel: userChannel(alice!.id) })
      .loginAs(bob!)
    await stream

    own.assertStatus(204)
    foreign.assertStatus(400)
  })

  test('tells the other apps to pull after an accepted push', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const capture = captureBroadcasts()

    const id = uuidv7()
    await pushAs(client, user, [mutation({ entity: 'notebooks', id, data: notebookPayload(id) })])
    await capture.stop()

    assert.deepEqual(capture.messages, [
      { channel: userChannel(user.id), payload: { type: 'changed' } },
    ])
  })

  test('names the sending tab in the signal of its push', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const capture = captureBroadcasts()
    const origin = uuidv7()

    const id = uuidv7()
    await client
      .post('/api/sync/push')
      .json({ mutations: [mutation({ entity: 'notebooks', id, data: notebookPayload(id) })] })
      .loginAs(user)
      .header(expectedUserHeader, user.id)
      .header(syncClientHeader, origin)
    await capture.stop()

    assert.deepEqual(capture.messages, [
      { channel: userChannel(user.id), payload: { type: 'changed', origin } },
    ])
  })

  test('stays silent after a push that wrote nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const capture = captureBroadcasts()

    await pushAs(client, user, [])
    await capture.stop()

    assert.deepEqual(capture.messages, [])
  })
})
