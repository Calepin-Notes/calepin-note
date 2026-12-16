import { assert, describe, test } from 'vitest'
import { base64Length, isBase64 } from './base64.js'

describe('isBase64', () => {
  test('accepts padded base64 whose length is a multiple of four', () => {
    assert.isTrue(isBase64(''))
    assert.isTrue(isBase64('QUJD'))
    assert.isTrue(isBase64('QUI='))
    assert.isTrue(isBase64('QQ=='))
  })

  test('refuses foreign characters, whitespace, bad padding and data: URIs', () => {
    assert.isFalse(isBase64('QUJD\n'))
    assert.isFalse(isBase64('QU*D'))
    assert.isFalse(isBase64('QUJ'))
    assert.isFalse(isBase64('data:image/png;base64,QUJD'))
  })
})

describe('base64Length', () => {
  test('matches the encoded length of a buffer', () => {
    const sizes = [0, 1, 2, 3, 1000, 1024 * 1024]
    assert.deepEqual(
      sizes.map(base64Length),
      sizes.map((size) => btoa('\u0000'.repeat(size)).length)
    )
  })
})
