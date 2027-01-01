import { assert, describe, test } from 'vitest'
import { maxProAttachmentBytes } from '../attachments.js'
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
    assert.isFalse(isBase64('Q==='))
    assert.isFalse(isBase64('===='))
    assert.isFalse(isBase64('QQ==QUJD'))
  })

  test('reads the text of the largest file any plan accepts', () => {
    const largest = 'QUJD'.repeat(Math.ceil(maxProAttachmentBytes / 3))
    assert.isTrue(isBase64(largest))
    assert.isFalse(isBase64(`${largest.slice(0, -1)}*`))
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
