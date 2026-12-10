import { expect, test } from 'vitest'
import { importDates } from './import_dates'

const now = '2026-12-10T12:00:00.000Z'

test('keeps the dates written in the file', () => {
  const dates = importDates({ created: '2024-05-01T08:00:00Z', updated: '2024-06-01T09:30:00Z', now })

  expect(dates).toEqual({ created_at: '2024-05-01T08:00:00.000Z', updated_at: '2024-06-01T09:30:00.000Z' })
})

test('prefers written dates over the file time', () => {
  const dates = importDates({
    created: '2024-05-01',
    updated: '2024-06-01',
    fileModified: Date.UTC(2025, 0, 1),
    now,
  })

  expect(dates.updated_at).toBe('2024-06-01T00:00:00.000Z')
})

test('falls back to the file time for both dates', () => {
  const dates = importDates({ fileModified: Date.UTC(2023, 2, 4, 5, 6, 7), now })

  expect(dates).toEqual({ created_at: '2023-03-04T05:06:07.000Z', updated_at: '2023-03-04T05:06:07.000Z' })
})

test('uses the file time as the modification date of a note that only says when it was created', () => {
  const dates = importDates({ created: '2020-01-01T00:00:00Z', fileModified: Date.UTC(2023, 0, 1), now })

  expect(dates).toEqual({ created_at: '2020-01-01T00:00:00.000Z', updated_at: '2023-01-01T00:00:00.000Z' })
})

test('falls back to now without any date', () => {
  expect(importDates({ now })).toEqual({ created_at: now, updated_at: now })
})

test('drops dates it cannot read', () => {
  expect(importDates({ created: 'last tuesday', updated: '', now })).toEqual({
    created_at: now,
    updated_at: now,
  })
})

test('drops dates in the future', () => {
  const dates = importDates({ created: '2999-01-01T00:00:00Z', fileModified: Date.UTC(2999, 0, 1), now })

  expect(dates).toEqual({ created_at: now, updated_at: now })
})

test('never creates a note after its last modification', () => {
  const dates = importDates({ created: '2024-06-01T00:00:00Z', updated: '2024-05-01T00:00:00Z', now })

  expect(dates).toEqual({ created_at: '2024-05-01T00:00:00.000Z', updated_at: '2024-05-01T00:00:00.000Z' })
})
