import { expect, test } from 'vitest'
import { brand } from '@calepin/shared/brand'
import { localDatabaseName } from './local_database'

test('names the database after the user', () => {
  expect(localDatabaseName('abc')).toBe(`${brand.slug}-abc`)
  expect(localDatabaseName('abc')).not.toBe(localDatabaseName('def'))
})
