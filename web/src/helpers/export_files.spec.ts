import { expect, test } from 'vitest'
import { brand } from '@calepin/shared'
import {
  baseName,
  exportExtensions,
  exportMimeTypes,
  fullArchiveName,
  notebookArchiveName,
} from './export_files'

const day = new Date(2026, 11, 8, 15, 30)

test('names the full archive after the brand slug and the local day', () => {
  expect(fullArchiveName(day)).toBe(`${brand.slug}-export-2026-12-08.zip`)
})

test('names a notebook archive after the sanitized notebook name', () => {
  expect(notebookArchiveName('Work: Q3/Q4', day)).toBe('Work- Q3-Q4-2026-12-08.zip')
  expect(notebookArchiveName('', day)).toBe('untitled-2026-12-08.zip')
})

test('keeps the last segment of an archive path', () => {
  expect(baseName('Work/Projects/Plan.md')).toBe('Plan.md')
  expect(baseName('Plan.md')).toBe('Plan.md')
})

test('maps each format to its extension and type', () => {
  expect(exportExtensions).toEqual({ markdown: '.md', html: '.html' })
  expect(exportMimeTypes.zip).toBe('application/zip')
  expect(exportMimeTypes.html).toContain('text/html')
})
