import { test } from '@japa/runner'
import { isUuid } from '#helpers/uuid'

test.group('helpers / uuid', () => {
  test('accepts a UUID in either case', ({ assert }) => {
    assert.isTrue(isUuid('0190c0de-0000-7000-8000-000000000020'))
    assert.isTrue(isUuid('0190C0DE-0000-7000-8000-00000000002F'))
  })

  test('refuses anything else', ({ assert }) => {
    assert.isFalse(isUuid('0190c0de-0000-7000-8000-00000000002'))
    assert.isFalse(isUuid('0190c0de-0000-7000-8000-000000000020 '))
    assert.isFalse(isUuid("0190c0de-0000-7000-8000-000000000020' OR 1=1"))
    assert.isFalse(isUuid(''))
    assert.isFalse(isUuid(undefined))
    assert.isFalse(isUuid(42))
  })
})
