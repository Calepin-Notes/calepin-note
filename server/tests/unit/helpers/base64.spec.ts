import { test } from '@japa/runner'
import { base64Length, isBase64 } from '#helpers/base64'

test.group('isBase64', () => {
  test('accepts padded and unpadded-length-multiple base64', ({ assert }) => {
    assert.isTrue(isBase64(''))
    assert.isTrue(isBase64('QUJD'))
    assert.isTrue(isBase64('QUI='))
    assert.isTrue(isBase64('QQ=='))
  })

  test('refuses foreign characters, whitespace and bad padding', ({ assert }) => {
    assert.isFalse(isBase64('QUJD\n'))
    assert.isFalse(isBase64('QU*D'))
    assert.isFalse(isBase64('QUJ'))
    assert.isFalse(isBase64('data:image/png;base64,QUJD'))
  })
})

test.group('base64Length', () => {
  test('matches the encoded length of a buffer', ({ assert }) => {
    ;[0, 1, 2, 3, 1000, 1024 * 1024].forEach((size) => {
      assert.equal(base64Length(size), Buffer.alloc(size).toString('base64').length)
    })
  })
})
