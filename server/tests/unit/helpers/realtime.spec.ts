import { test } from '@japa/runner'
import { canSubscribeToUserChannel, syncClientOrigin } from '#helpers/realtime'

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

  test('reads the sync client of a push from a UUID header', ({ assert }) => {
    assert.equal(
      syncClientOrigin(' 0193A1B2-C3D4-7E5F-8A9B-0C1D2E3F4A5B '),
      '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b'
    )
  })

  test('ignores a missing or malformed sync client header', ({ assert }) => {
    assert.isUndefined(syncClientOrigin(undefined))
    assert.isUndefined(syncClientOrigin(''))
    assert.isUndefined(syncClientOrigin('tab-1'))
  })
})
