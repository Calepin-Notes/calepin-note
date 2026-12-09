import { test } from '@japa/runner'
import { canSubscribeToUserChannel } from '#helpers/realtime'

test.group('helpers / realtime', () => {
  test('lets a user subscribe to their own channel', ({ assert }) => {
    assert.isTrue(canSubscribeToUserChannel('user-a', 'user-a'))
  })

  test('refuses the channel of another user', ({ assert }) => {
    assert.isFalse(canSubscribeToUserChannel('user-a', 'user-b'))
  })

  test('refuses a signed-out client', ({ assert }) => {
    assert.isFalse(canSubscribeToUserChannel(undefined, 'user-a'))
  })
})
