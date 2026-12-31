import { expect, test } from 'vitest'
import { brand } from './brand.js'
import {
  expectedUserHeader,
  isPulledEntity,
  isSyncEntity,
  maxPushBytes,
  pullOnlyEntities,
  syncClientHeader,
  syncEntities,
  syncErrorCodes,
} from './sync.js'

test('isSyncEntity accepts the synced tables only', () => {
  expect(syncEntities.every((entity) => isSyncEntity(entity))).toBe(true)
  expect(isSyncEntity('users')).toBe(false)
  expect(isSyncEntity(undefined)).toBe(false)
})

test('the push byte budget stays below the 20 MB accepted by the server', () => {
  expect(maxPushBytes).toBe(16 * 1024 * 1024)
  expect(maxPushBytes).toBeLessThan(20 * 1024 * 1024)
})

test('the expected-user header is a custom header free of the product name', () => {
  const words = [brand.name, brand.shortName, brand.slug, brand.urlScheme].flatMap((value) =>
    String(value).toLowerCase().split(/\W+/)
  )
  expect(expectedUserHeader).toMatch(/^X-[A-Za-z-]+$/)
  expect(
    words.filter(Boolean).some((word) => expectedUserHeader.toLowerCase().includes(word))
  ).toBe(false)
})

test('the sync client header is a custom header free of the product name', () => {
  const words = [brand.name, brand.shortName, brand.slug, brand.urlScheme].flatMap((value) =>
    String(value).toLowerCase().split(/\W+/)
  )
  expect(syncClientHeader).toMatch(/^X-[A-Za-z-]+$/)
  expect(words.filter(Boolean).some((word) => syncClientHeader.toLowerCase().includes(word))).toBe(
    false
  )
})

test('error codes follow the E_ convention', () => {
  expect(Object.values(syncErrorCodes).every((code) => /^E_[A-Z_]+$/.test(code))).toBe(true)
})

test('pull-only entities are pulled but never pushed', () => {
  expect(pullOnlyEntities.every((entity) => isPulledEntity(entity))).toBe(true)
  expect(pullOnlyEntities.some((entity) => isSyncEntity(entity))).toBe(false)
  expect(syncEntities.every((entity) => isPulledEntity(entity))).toBe(true)
  expect(isPulledEntity('users')).toBe(false)
})
