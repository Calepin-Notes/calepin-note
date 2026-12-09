import { test } from '@japa/runner'
import { isPostgresDataError, isUniqueViolation } from '#helpers/pg_errors'

test.group('helpers / pg_errors', () => {
  test('recognizes data exceptions and integrity violations', ({ assert }) => {
    assert.isTrue(isPostgresDataError({ code: '22021' }))
    assert.isTrue(isPostgresDataError({ code: '22008' }))
    assert.isTrue(isPostgresDataError({ code: '23505' }))
    assert.isTrue(isPostgresDataError({ code: '23514' }))
  })

  test('ignores other SQLSTATE classes and non-database errors', ({ assert }) => {
    assert.isFalse(isPostgresDataError({ code: '40001' }))
    assert.isFalse(isPostgresDataError({ code: '57014' }))
    assert.isFalse(isPostgresDataError({ code: 'E_ROW_NOT_FOUND' }))
    assert.isFalse(isPostgresDataError(new Error('boom')))
    assert.isFalse(isPostgresDataError(null))
    assert.isFalse(isPostgresDataError('22021'))
  })

  test('recognizes unique violations only', ({ assert }) => {
    assert.isTrue(isUniqueViolation({ code: '23505' }))
    assert.isFalse(isUniqueViolation({ code: '23514' }))
    assert.isFalse(isUniqueViolation(new Error('duplicate')))
    assert.isFalse(isUniqueViolation(null))
  })
})
