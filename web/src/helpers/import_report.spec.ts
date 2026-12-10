import { expect, test } from 'vitest'
import type { ImportedNote } from './import_note'
import { addImportBatch, batches, emptyImportReport, isEmptyImport } from './import_report'

function imported(overrides: Partial<ImportedNote>): ImportedNote {
  return {
    path: 'a.md',
    notebook: [],
    title: 'A',
    body: '',
    tags: [],
    status: 'none',
    pinned: false,
    created_at: '2026-12-10T12:00:00.000Z',
    updated_at: '2026-12-10T12:00:00.000Z',
    images: 0,
    truncated: false,
    ...overrides,
  }
}

test('starts with the files already skipped', () => {
  const report = emptyImportReport([{ path: 'a.pdf', reason: 'unsupported' }])

  expect(report).toEqual({
    notebooks: 0,
    notes: 0,
    tags: 0,
    images: 0,
    truncated: 0,
    skipped: [{ path: 'a.pdf', reason: 'unsupported' }],
  })
})

test('adds up batches', () => {
  const first = addImportBatch(
    emptyImportReport(),
    [imported({ images: 2 }), imported({ truncated: true })],
    {
      notebooks: 1,
      notes: 2,
      tags: 3,
    }
  )

  const report = addImportBatch(first, [imported({ images: 1 })], { notebooks: 0, notes: 1, tags: 0 })

  expect(report).toMatchObject({ notebooks: 1, notes: 3, tags: 3, images: 3, truncated: 1 })
})

test('tells an import that found nothing', () => {
  expect(isEmptyImport(emptyImportReport())).toBe(true)
  expect(isEmptyImport(emptyImportReport([{ path: 'a.pdf', reason: 'unsupported' }]))).toBe(false)
  expect(isEmptyImport({ ...emptyImportReport(), failed: 'boom' })).toBe(false)
})

test('cuts a list in batches', () => {
  expect(batches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
  expect(batches([], 2)).toEqual([])
})
