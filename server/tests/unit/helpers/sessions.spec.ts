import { test } from '@japa/runner'
import { otherSessionIds } from '#helpers/sessions'

test.group('otherSessionIds', () => {
  test('keeps every session but the current one', ({ assert }) => {
    const ids = otherSessionIds([{ id: 'a' }, { id: 'current' }, { id: 'b' }], 'current')

    assert.deepEqual(ids, ['a', 'b'])
  })

  test('answers nothing when the current session is the only one', ({ assert }) => {
    assert.deepEqual(otherSessionIds([{ id: 'current' }], 'current'), [])
  })

  test('answers nothing for an account without sessions', ({ assert }) => {
    assert.deepEqual(otherSessionIds([], 'current'), [])
  })
})
