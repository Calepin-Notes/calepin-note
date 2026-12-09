import { test } from '@japa/runner'
import { escapeLikePattern, hasNulCharacter } from '#helpers/text'

test.group('helpers / text', () => {
  test('detects a NUL character anywhere in a string', ({ assert }) => {
    assert.isTrue(hasNulCharacter('\u0000'))
    assert.isTrue(hasNulCharacter('before\u0000after'))
  })

  test('accepts strings without NUL, other control characters included', ({ assert }) => {
    assert.isFalse(hasNulCharacter(''))
    assert.isFalse(hasNulCharacter('line\n\ttab\u0001'))
    assert.isFalse(hasNulCharacter('\\u0000 written as text'))
  })

  test('escapes LIKE wildcards and the escape character', ({ assert }) => {
    assert.equal(escapeLikePattern('100%_done\\'), '100\\%\\_done\\\\')
    assert.equal(escapeLikePattern('plain'), 'plain')
  })
})
