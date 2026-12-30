import { test } from '@japa/runner'
import { ConnectTimeoutError, connectTimeoutShare } from '#helpers/connect_timeout'
import { isConnectError } from '#helpers/network_errors'

test.group('helpers / connect_timeout', () => {
  test('shares the time left between the addresses still to try', ({ assert }) => {
    assert.equal(connectTimeoutShare(5000, 4), 1250)
    assert.equal(connectTimeoutShare(1000, 3), 333)
  })

  test('gives the last address all the time left', ({ assert }) => {
    assert.equal(connectTimeoutShare(1800, 1), 1800)
  })

  test('never answers less than one millisecond', ({ assert }) => {
    assert.equal(connectTimeoutShare(0, 2), 1)
    assert.equal(connectTimeoutShare(-50, 2), 1)
    assert.equal(connectTimeoutShare(3, 1000), 1)
  })

  test('a connect timeout lets the next address be tried', ({ assert }) => {
    assert.isTrue(isConnectError(new ConnectTimeoutError(100)))
  })
})
