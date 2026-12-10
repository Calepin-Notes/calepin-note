import { test } from '@japa/runner'
import { isConnectError, isMissingRecordError } from '#helpers/network_errors'

const coded = (code: unknown) => Object.assign(new Error('failed'), { code })

test.group('helpers / network_errors', () => {
  test('a missing record is {$self}')
    .with(['ENODATA', 'ENOTFOUND'])
    .run(({ assert }, code) => {
      assert.isTrue(isMissingRecordError(coded(code)))
    })

  test('{$self} is not a missing record')
    .with(['ETIMEOUT', 'ECANCELLED', 'ESERVFAIL', 'EREFUSED', 'ECONNREFUSED'])
    .run(({ assert }, code) => {
      assert.isFalse(isMissingRecordError(coded(code)))
    })

  test('a connect error is {$self}')
    .with(['ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'EADDRNOTAVAIL', 'ETIMEDOUT'])
    .run(({ assert }, code) => {
      assert.isTrue(isConnectError(coded(code)))
    })

  test('{$self} is not a connect error')
    .with(['ECONNRESET', 'ABORT_ERR', 'EPIPE', 'CERT_HAS_EXPIRED', 'ENOTFOUND'])
    .run(({ assert }, code) => {
      assert.isFalse(isConnectError(coded(code)))
    })

  test('values without a string code are neither', ({ assert }) => {
    const values = [new Error('plain'), coded(111), null, undefined, 'ECONNREFUSED', { code: null }]

    assert.isFalse(values.some(isMissingRecordError))
    assert.isFalse(values.some(isConnectError))
  })
})
