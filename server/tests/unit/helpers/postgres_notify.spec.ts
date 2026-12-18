import { test } from '@japa/runner'
import {
  CHANNEL_NAME_MAX_BYTES,
  NOTIFY_PAYLOAD_MAX_BYTES,
  decodeNotifyMessage,
  encodeNotifyMessage,
  fitsNotifyPayload,
  isValidChannelName,
  reconnectDelay,
} from '#helpers/postgres_notify'

test.group('postgres_notify / isValidChannelName', () => {
  test('accepts the channels of Transmit', ({ assert }) => {
    assert.isTrue(isValidChannelName('transmit::broadcast'))
    assert.isTrue(isValidChannelName('transmit::broadcast::subscriptions'))
  })

  test('accepts a name of exactly the maximum length', ({ assert }) => {
    assert.isTrue(isValidChannelName('c'.repeat(CHANNEL_NAME_MAX_BYTES)))
  })

  test('refuses an empty name', ({ assert }) => {
    assert.isFalse(isValidChannelName(''))
  })

  test('counts bytes, not characters', ({ assert }) => {
    assert.isFalse(isValidChannelName('é'.repeat(32)))
  })
})

test.group('postgres_notify / payloads', () => {
  test('a message survives encoding and decoding', ({ assert }) => {
    const message = {
      busId: 'bus-1',
      payload: { channel: 'users/1', payload: { type: 'changed' } },
    }

    assert.deepEqual(decodeNotifyMessage(encodeNotifyMessage(message)), message)
  })

  test('keeps a null payload', ({ assert }) => {
    assert.deepEqual(decodeNotifyMessage('{"busId":"b","payload":null}'), {
      busId: 'b',
      payload: null,
    })
  })

  test('ignores a payload that is not JSON', ({ assert }) => {
    assert.isNull(decodeNotifyMessage('hello'))
  })

  test('ignores JSON without a bus id or a payload', ({ assert }) => {
    assert.isNull(decodeNotifyMessage('{"payload":1}'))
    assert.isNull(decodeNotifyMessage('{"busId":"b"}'))
    assert.isNull(decodeNotifyMessage('["b", 1]'))
    assert.isNull(decodeNotifyMessage('null'))
  })

  test('a payload fits up to the NOTIFY limit, in bytes', ({ assert }) => {
    assert.isTrue(fitsNotifyPayload('a'.repeat(NOTIFY_PAYLOAD_MAX_BYTES)))
    assert.isFalse(fitsNotifyPayload('a'.repeat(NOTIFY_PAYLOAD_MAX_BYTES + 1)))
    assert.isFalse(fitsNotifyPayload('é'.repeat(4000)))
  })
})

test.group('postgres_notify / reconnectDelay', () => {
  test('doubles from the minimum', ({ assert }) => {
    const range = { min: 100, max: 10_000 }

    assert.deepEqual(
      [0, 1, 2, 3].map((attempt) => reconnectDelay(attempt, range)),
      [100, 200, 400, 800]
    )
  })

  test('never exceeds the maximum', ({ assert }) => {
    assert.equal(reconnectDelay(40, { min: 100, max: 5_000 }), 5_000)
  })
})
